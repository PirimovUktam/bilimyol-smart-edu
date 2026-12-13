import type { PhysicsSimKind, PhysicsSliderSpec } from '@/domain/entities/Lesson';

export interface PhysicsReadout {
  symbol: string;
  label: string;
  value: string;
  rawValue: number;
  unit: string;
  highlight?: boolean;
}

export interface PhysicsGraphPoint {
  x: number;
  y: number;
}

export interface PhysicsGraphModel {
  title: string;
  xLabel: string;
  yLabel: string;
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
  points: PhysicsGraphPoint[];
  secondaryPoints?: PhysicsGraphPoint[];
  secondaryLabel?: string;
  activePoint: { x: number; y: number; label: string };
}

export interface PhysicsStatusBanner {
  tone: 'emerald' | 'amber' | 'indigo' | 'rose';
  text: string;
}

export interface PhysicsSimulationOutput {
  simKind: PhysicsSimKind;
  timeSeconds: number;
  readouts: PhysicsReadout[];
  graph: PhysicsGraphModel;
  statusBanner?: PhysicsStatusBanner;
  scene: Record<string, number | string | boolean>;
}

export const ALL_PHYSICS_SIM_KINDS: PhysicsSimKind[] = [
  'measurement_si',
  'measurement_error',
  'math_trig_toolkit',
  'vector_addition',
  'motion_graphs',
  'kinematics_1d',
  'projectile_freefall',
  'newton_dynamics',
  'energy_skate_ramp',
  'momentum_collisions',
  'rotational_statics',
  'universal_gravitation',
  'buoyancy_archimedes',
  'kinetic_gas_particles',
  'ideal_gas_laws',
  'humidity_surface_tension',
  'solids_elasticity_young',
  'calorimetry_heating',
  'thermodynamic_engine',
  'coulomb_electric_field',
  'capacitor_lab',
  'ohm_circuit_lab',
  'series_parallel_circuits',
  'kirchhoff_networks',
  'current_in_media_electrolysis',
  'magnetic_induction',
  'ac_transformer_lab',
  'harmonic_oscillator',
  'resonance_damping',
  'wave_propagation',
  'lc_electromagnetic_wave',
  'snell_refraction',
  'spherical_mirror_lab',
  'thin_lens_optics',
  'double_slit_interference',
  'polarization_malus',
  'relativistic_kinematics',
  'relativistic_energy',
  'photoelectric_effect',
  'bohr_atom_levels',
  'radioactive_decay',
  'nuclear_fission_fusion',
];

const fmt = (n: number, digits = 2): string => {
  if (!Number.isFinite(n)) return '0';
  const abs = Math.abs(n);
  if (abs === 0) return '0';
  if (abs >= 10000 || abs < 0.001) return n.toExponential(2);
  return Number(n.toFixed(digits)).toString();
};

const readout = (
  symbol: string,
  label: string,
  rawValue: number,
  unit: string,
  digits = 2,
  highlight = false,
): PhysicsReadout => ({
  symbol,
  label,
  rawValue: Number.isFinite(rawValue) ? rawValue : 0,
  value: fmt(rawValue, digits),
  unit,
  highlight,
});

const sampleCurve = (
  xMin: number,
  xMax: number,
  steps: number,
  fn: (x: number) => number,
): PhysicsGraphPoint[] => {
  const pts: PhysicsGraphPoint[] = [];
  const count = Math.max(8, steps);
  for (let i = 0; i <= count; i++) {
    const x = xMin + ((xMax - xMin) * i) / count;
    const rawY = fn(x);
    pts.push({ x, y: Number.isFinite(rawY) ? rawY : 0 });
  }
  return pts;
};

const buildGraph = (
  title: string,
  xLabel: string,
  yLabel: string,
  xMin: number,
  xMax: number,
  points: PhysicsGraphPoint[],
  activePoint: { x: number; y: number; label: string },
  extra?: {
    yMinOverride?: number;
    yMaxOverride?: number;
    secondaryPoints?: PhysicsGraphPoint[];
    secondaryLabel?: string;
  },
): PhysicsGraphModel => {
  const allY = [
    ...points.map((p) => p.y),
    ...(extra?.secondaryPoints?.map((p) => p.y) ?? []),
    activePoint.y,
    0,
  ];
  let yMin = extra?.yMinOverride ?? Math.min(...allY);
  let yMax = extra?.yMaxOverride ?? Math.max(...allY);
  if (!Number.isFinite(yMin)) yMin = 0;
  if (!Number.isFinite(yMax)) yMax = 1;
  if (Math.abs(yMax - yMin) < 1e-6) {
    yMin -= 1;
    yMax += 1;
  } else {
    const pad = (yMax - yMin) * 0.08;
    if (extra?.yMaxOverride === undefined) yMax += pad;
    if (extra?.yMinOverride === undefined && yMin < 0) yMin -= pad;
  }
  return {
    title,
    xLabel,
    yLabel,
    xMin,
    xMax: xMax > xMin ? xMax : xMin + 1,
    yMin,
    yMax,
    points,
    secondaryPoints: extra?.secondaryPoints,
    secondaryLabel: extra?.secondaryLabel,
    activePoint: {
      x: Math.min(Math.max(activePoint.x, xMin), xMax > xMin ? xMax : xMin + 1),
      y: Number.isFinite(activePoint.y) ? activePoint.y : 0,
      label: activePoint.label,
    },
  };
};

export function wavelengthNmToHex(nm: number): string {
  if (nm < 380) return '#7c3aed';
  if (nm < 440) return '#6366f1';
  if (nm < 490) return '#2563eb';
  if (nm < 515) return '#06b6d4';
  if (nm < 565) return '#10b981';
  if (nm < 590) return '#eab308';
  if (nm < 625) return '#f97316';
  return '#ef4444';
}

const SLIDER_CATALOG: Record<PhysicsSimKind, PhysicsSliderSpec[]> = {
  measurement_si: [
    { id: 'lengthCm', symbol: 'L', label: 'Uzunlik (sm)', unit: 'cm', min: 10, max: 250, step: 5, defaultValue: 120 },
    { id: 'timeMin', symbol: 't', label: 'Vaqt (daqiqa)', unit: 'min', min: 0.5, max: 10, step: 0.5, defaultValue: 2 },
    { id: 'massG', symbol: 'm', label: 'Massa (gramm)', unit: 'g', min: 100, max: 5000, step: 100, defaultValue: 1500 },
  ],
  measurement_error: [
    { id: 'trueLengthMm', symbol: 'L_0', label: 'Buyum uzunligi', unit: 'mm', min: 20, max: 120, step: 2, defaultValue: 50 },
    { id: 'scaleStepMm', symbol: 'c', label: 'Bo‘linma qiymati', unit: 'mm', min: 0.5, max: 5, step: 0.5, defaultValue: 1 },
    { id: 'trials', symbol: 'N', label: 'O‘lchashlar soni', unit: 'marta', min: 3, max: 10, step: 1, defaultValue: 5 },
  ],
  math_trig_toolkit: [
    { id: 'hypotenuse', symbol: 'c', label: 'Gipotenuza (Kuch moduli)', unit: 'N', min: 5, max: 50, step: 1, defaultValue: 20 },
    { id: 'alpha', symbol: 'α', label: 'O‘tkir burchak', unit: '°', min: 5, max: 85, step: 5, defaultValue: 30 },
    { id: 'expN', symbol: 'n', label: '10ⁿ daraja ko‘rsatkichi', unit: '', min: -6, max: 6, step: 1, defaultValue: 3 },
  ],
  vector_addition: [
    { id: 'a', symbol: 'A', label: 'A vektor moduli', unit: 'N', min: 2, max: 20, step: 1, defaultValue: 6 },
    { id: 'b', symbol: 'B', label: 'B vektor moduli', unit: 'N', min: 2, max: 20, step: 1, defaultValue: 8 },
    { id: 'theta', symbol: 'θ', label: 'Orasidagi burchak', unit: '°', min: 0, max: 180, step: 5, defaultValue: 90 },
  ],
  motion_graphs: [
    { id: 'x0', symbol: 'x_0', label: 'Boshlang‘ich koordinata', unit: 'm', min: 0, max: 20, step: 1, defaultValue: 4 },
    { id: 'v', symbol: 'v', label: 'Tezlik proyeksiyasi', unit: 'm/s', min: -6, max: 10, step: 0.5, defaultValue: 3 },
    { id: 'duration', symbol: 't', label: 'Kuzatuv vaqti', unit: 's', min: 1, max: 10, step: 0.5, defaultValue: 5 },
  ],
  kinematics_1d: [
    { id: 'v0', symbol: 'v_0', label: 'Boshlang‘ich tezlik', unit: 'm/s', min: 0, max: 20, step: 1, defaultValue: 4 },
    { id: 'a', symbol: 'a', label: 'Tezlanish', unit: 'm/s²', min: -4, max: 8, step: 0.5, defaultValue: 2 },
    { id: 'tMax', symbol: 't', label: 'Harakat vaqti', unit: 's', min: 2, max: 10, step: 1, defaultValue: 5 },
  ],
  projectile_freefall: [
    { id: 'v0', symbol: 'v_0', label: 'Boshlang‘ich tezlik', unit: 'm/s', min: 5, max: 30, step: 1, defaultValue: 20 },
    { id: 'alpha', symbol: 'α', label: 'Otish burchagi', unit: '°', min: 15, max: 90, step: 5, defaultValue: 45 },
    { id: 'g', symbol: 'g', label: 'Erkin tushish tezlanishi', unit: 'm/s²', min: 1.6, max: 20, step: 0.2, defaultValue: 10 },
  ],
  newton_dynamics: [
    { id: 'F', symbol: 'F', label: 'Tortish kuchi', unit: 'N', min: 0, max: 60, step: 1, defaultValue: 30 },
    { id: 'm', symbol: 'm', label: 'Jism massasi', unit: 'kg', min: 1, max: 15, step: 0.5, defaultValue: 5 },
    { id: 'mu', symbol: 'μ', label: 'Ishqalanish koeffitsiyenti', unit: '', min: 0, max: 0.6, step: 0.05, defaultValue: 0.2 },
  ],
  energy_skate_ramp: [
    { id: 'm', symbol: 'm', label: 'Massa', unit: 'kg', min: 1, max: 10, step: 0.5, defaultValue: 2 },
    { id: 'h0', symbol: 'h_0', label: 'Boshlang‘ich balandlik', unit: 'm', min: 1, max: 12, step: 0.5, defaultValue: 5 },
    { id: 'damping', symbol: 'γ', label: 'Ishqalanish ulushi', unit: '', min: 0, max: 0.3, step: 0.02, defaultValue: 0 },
  ],
  momentum_collisions: [
    { id: 'm1', symbol: 'm_1', label: '1-aravacha massasi', unit: 'kg', min: 1, max: 10, step: 0.5, defaultValue: 4 },
    { id: 'm2', symbol: 'm_2', label: '2-aravacha massasi', unit: 'kg', min: 1, max: 10, step: 0.5, defaultValue: 2 },
    { id: 'e', symbol: 'e', label: 'Elastiklik (0=noelastik, 1=elastik)', unit: '', min: 0, max: 1, step: 0.1, defaultValue: 1 },
  ],
  rotational_statics: [
    { id: 'm1', symbol: 'm_1', label: 'Chap yuk massasi', unit: 'kg', min: 1, max: 12, step: 0.5, defaultValue: 6 },
    { id: 'd1', symbol: 'd_1', label: 'Chap kuch yelkasi', unit: 'm', min: 0.2, max: 2.0, step: 0.1, defaultValue: 0.8 },
    { id: 'd2', symbol: 'd_2', label: 'O‘ng kuch yelkasi (m₂=4 kg)', unit: 'm', min: 0.2, max: 2.4, step: 0.1, defaultValue: 1.2 },
  ],
  universal_gravitation: [
    { id: 'altKm', symbol: 'h', label: 'Orbita balandligi', unit: 'km', min: 0, max: 12800, step: 200, defaultValue: 1600 },
    { id: 'satMassKg', symbol: 'm', label: 'Yo‘ldosh massasi', unit: 'kg', min: 100, max: 2000, step: 100, defaultValue: 500 },
    { id: 'planetMassRatio', symbol: 'M/M⊕', label: 'Sayyora massasi nisbati', unit: 'M⊕', min: 0.5, max: 3.0, step: 0.25, defaultValue: 1.0 },
  ],
  buoyancy_archimedes: [
    { id: 'rhoObj', symbol: 'ρ_j', label: 'Jism zichligi', unit: 'kg/m³', min: 200, max: 3000, step: 100, defaultValue: 700 },
    { id: 'rhoFluid', symbol: 'ρ_s', label: 'Suyuqlik zichligi', unit: 'kg/m³', min: 700, max: 2000, step: 100, defaultValue: 1000 },
    { id: 'volumeL', symbol: 'V', label: 'Jism hajmi', unit: 'L', min: 1, max: 10, step: 0.5, defaultValue: 4 },
  ],
  kinetic_gas_particles: [
    { id: 'moles', symbol: 'ν', label: 'Modda miqdori', unit: 'mol', min: 0.5, max: 5, step: 0.5, defaultValue: 2 },
    { id: 'tempK', symbol: 'T', label: 'Absolyut temperatura', unit: 'K', min: 150, max: 600, step: 10, defaultValue: 300 },
    { id: 'volumeL', symbol: 'V', label: 'Idish hajmi', unit: 'L', min: 5, max: 30, step: 1, defaultValue: 10 },
  ],
  ideal_gas_laws: [
    { id: 'volumeL', symbol: 'V', label: 'Gaz hajmi', unit: 'L', min: 2, max: 20, step: 0.5, defaultValue: 8 },
    { id: 'tempK', symbol: 'T', label: 'Temperatura', unit: 'K', min: 200, max: 600, step: 10, defaultValue: 320 },
    { id: 'moles', symbol: 'ν', label: 'Modda miqdori', unit: 'mol', min: 0.5, max: 4, step: 0.5, defaultValue: 1.5 },
  ],
  humidity_surface_tension: [
    { id: 'sigmaMn', symbol: 'σ', label: 'Sirt taranglik koeffitsiyenti', unit: 'mN/m', min: 20, max: 80, step: 2, defaultValue: 73 },
    { id: 'radiusMm', symbol: 'r', label: 'Kapillyar naycha radiusi', unit: 'mm', min: 0.2, max: 2.0, step: 0.1, defaultValue: 0.5 },
    { id: 'humidityPct', symbol: 'φ', label: 'Nisbiy namlik (20°C)', unit: '%', min: 10, max: 100, step: 5, defaultValue: 60 },
  ],
  solids_elasticity_young: [
    { id: 'forceKn', symbol: 'F', label: 'Cho‘zuvchi kuch', unit: 'kN', min: 1, max: 40, step: 1, defaultValue: 12 },
    { id: 'areaMm2', symbol: 'S', label: 'Ko‘ndalang kesim yuzi', unit: 'mm²', min: 10, max: 100, step: 5, defaultValue: 30 },
    { id: 'youngGpa', symbol: 'E', label: 'Yung moduli (70=Al, 200=Po‘lat)', unit: 'GPa', min: 70, max: 210, step: 10, defaultValue: 200 },
  ],
  calorimetry_heating: [
    { id: 'massKg', symbol: 'm', label: 'Modda massasi', unit: 'kg', min: 0.5, max: 5, step: 0.5, defaultValue: 1 },
    { id: 'powerKw', symbol: 'P', label: 'Isitkich quvvati', unit: 'kW', min: 0.5, max: 4, step: 0.5, defaultValue: 2 },
    { id: 't0C', symbol: 't_0', label: 'Boshlang‘ich harorat', unit: '°C', min: -20, max: 40, step: 5, defaultValue: -10 },
  ],
  thermodynamic_engine: [
    { id: 'T1', symbol: 'T_1', label: 'Isitkich harorati', unit: 'K', min: 400, max: 1000, step: 20, defaultValue: 600 },
    { id: 'T2', symbol: 'T_2', label: 'Sovitkich harorati', unit: 'K', min: 200, max: 390, step: 10, defaultValue: 300 },
    { id: 'Q1', symbol: 'Q_1', label: 'Isitkichdan olingan issiqlik', unit: 'kJ', min: 10, max: 120, step: 5, defaultValue: 80 },
  ],
  coulomb_electric_field: [
    { id: 'q1', symbol: 'q_1', label: '1-zaryad miqdori', unit: 'μC', min: -10, max: 10, step: 1, defaultValue: 4 },
    { id: 'q2', symbol: 'q_2', label: '2-zaryad miqdori', unit: 'μC', min: -10, max: 10, step: 1, defaultValue: -4 },
    { id: 'distCm', symbol: 'r', label: 'Zaryadlar orasi', unit: 'cm', min: 5, max: 50, step: 1, defaultValue: 20 },
  ],
  capacitor_lab: [
    { id: 'areaCm2', symbol: 'S', label: 'Qoplama yuzi', unit: 'cm²', min: 50, max: 500, step: 25, defaultValue: 200 },
    { id: 'gapMm', symbol: 'd', label: 'Qoplamalar orasi', unit: 'mm', min: 1, max: 10, step: 0.5, defaultValue: 2 },
    { id: 'voltageV', symbol: 'U', label: 'Kuchlanish', unit: 'V', min: 10, max: 200, step: 10, defaultValue: 100 },
  ],
  ohm_circuit_lab: [
    { id: 'emf', symbol: 'ℰ', label: 'Manba EYuKi', unit: 'V', min: 3, max: 24, step: 1, defaultValue: 12 },
    { id: 'R', symbol: 'R', label: 'Tashqi qarshilik', unit: 'Ω', min: 1, max: 20, step: 0.5, defaultValue: 4 },
    { id: 'r', symbol: 'r', label: 'Ichki qarshilik', unit: 'Ω', min: 0.5, max: 5, step: 0.5, defaultValue: 2 },
  ],
  series_parallel_circuits: [
    { id: 'R1', symbol: 'R_1', label: '1-rezistor qarshiligi', unit: 'Ω', min: 2, max: 20, step: 1, defaultValue: 6 },
    { id: 'R2', symbol: 'R_2', label: '2-rezistor qarshiligi', unit: 'Ω', min: 2, max: 20, step: 1, defaultValue: 12 },
    { id: 'mode', symbol: 'M', label: 'Ulash turi (0=ketma-ket, 1=parallel)', unit: '', min: 0, max: 1, step: 1, defaultValue: 0 },
  ],
  kirchhoff_networks: [
    { id: 'E1', symbol: 'ℰ_1', label: '1-manba EYuKi (R₁=4 Ω)', unit: 'V', min: 2, max: 24, step: 1, defaultValue: 12 },
    { id: 'E2', symbol: 'ℰ_2', label: '2-manba EYuKi (R₂=6 Ω)', unit: 'V', min: 0, max: 24, step: 1, defaultValue: 6 },
    { id: 'R3', symbol: 'R_3', label: 'Markaziy shoxobcha qarshiligi', unit: 'Ω', min: 2, max: 20, step: 1, defaultValue: 4 },
  ],
  current_in_media_electrolysis: [
    { id: 'currentA', symbol: 'I', label: 'Elektroliz tok kuchi', unit: 'A', min: 0.5, max: 10, step: 0.5, defaultValue: 4 },
    { id: 'timeMin', symbol: 't', label: 'Elektroliz davomiyligi', unit: 'min', min: 5, max: 60, step: 5, defaultValue: 25 },
    { id: 'kMgPerC', symbol: 'k', label: 'Elektrokimyoviy ekvivalent', unit: 'mg/C', min: 0.1, max: 1.2, step: 0.01, defaultValue: 0.33 },
  ],
  magnetic_induction: [
    { id: 'B', symbol: 'B', label: 'Magnit induksiyasi', unit: 'T', min: 0.1, max: 2.0, step: 0.1, defaultValue: 0.8 },
    { id: 'turns', symbol: 'N', label: 'G‘altak o‘ramlar soni', unit: 'ta', min: 50, max: 500, step: 25, defaultValue: 200 },
    { id: 'omega', symbol: 'ω', label: 'Magnit harakat chastotasi', unit: 'rad/s', min: 1, max: 15, step: 0.5, defaultValue: 5 },
  ],
  ac_transformer_lab: [
    { id: 'freqHz', symbol: 'f', label: 'O‘zgaruvchan tok chastotasi', unit: 'Hz', min: 20, max: 150, step: 5, defaultValue: 50 },
    { id: 'indMh', symbol: 'L', label: 'Yuklama induktivligi', unit: 'mH', min: 20, max: 200, step: 10, defaultValue: 100 },
    { id: 'turnsRatio', symbol: 'N₂/N₁', label: 'Transformator o‘ramlar nisbati', unit: '', min: 0.2, max: 3.0, step: 0.2, defaultValue: 2.0 },
  ],
  harmonic_oscillator: [
    { id: 'm', symbol: 'm', label: 'Yuk massasi', unit: 'kg', min: 0.2, max: 5.0, step: 0.2, defaultValue: 1.0 },
    { id: 'k', symbol: 'k', label: 'Prujina bikirligi', unit: 'N/m', min: 5, max: 100, step: 5, defaultValue: 25 },
    { id: 'ampCm', symbol: 'A', label: 'Amplituda', unit: 'cm', min: 2, max: 20, step: 1, defaultValue: 10 },
  ],
  resonance_damping: [
    { id: 'omega0', symbol: 'ω_0', label: 'Xususiy chastota', unit: 'rad/s', min: 2, max: 10, step: 0.5, defaultValue: 6 },
    { id: 'omega', symbol: 'ω', label: 'Majburlovchi chastota', unit: 'rad/s', min: 1, max: 12, step: 0.25, defaultValue: 6 },
    { id: 'beta', symbol: 'β', label: 'So‘nish koeffitsiyenti', unit: 's⁻¹', min: 0.3, max: 3.0, step: 0.1, defaultValue: 0.6 },
  ],
  wave_propagation: [
    { id: 'freq', symbol: 'f', label: 'To‘lqin chastotasi', unit: 'Hz', min: 0.5, max: 5.0, step: 0.25, defaultValue: 2.0 },
    { id: 'speed', symbol: 'v', label: 'To‘lqin tezligi', unit: 'm/s', min: 2, max: 20, step: 1, defaultValue: 8 },
    { id: 'ampCm', symbol: 'A', label: 'Amplituda', unit: 'cm', min: 2, max: 15, step: 1, defaultValue: 6 },
  ],
  lc_electromagnetic_wave: [
    { id: 'indMh', symbol: 'L', label: 'G‘altak induktivligi', unit: 'mH', min: 1, max: 50, step: 1, defaultValue: 10 },
    { id: 'capUf', symbol: 'C', label: 'Kondensator sig‘imi', unit: 'μF', min: 1, max: 50, step: 1, defaultValue: 10 },
    { id: 'umV', symbol: 'U_m', label: 'Maksimal kuchlanish', unit: 'V', min: 5, max: 50, step: 5, defaultValue: 20 },
  ],
  snell_refraction: [
    { id: 'alpha', symbol: 'α', label: 'Tushish burchagi', unit: '°', min: 0, max: 85, step: 1, defaultValue: 35 },
    { id: 'n1', symbol: 'n_1', label: '1-muhit sindirish ko‘rsatkichi', unit: '', min: 1.0, max: 2.0, step: 0.05, defaultValue: 1.0 },
    { id: 'n2', symbol: 'n_2', label: '2-muhit sindirish ko‘rsatkichi', unit: '', min: 1.0, max: 2.0, step: 0.05, defaultValue: 1.5 },
  ],
  spherical_mirror_lab: [
    { id: 'radiusCm', symbol: 'R', label: 'Egrilik radiusi (+botiq, −qavariq)', unit: 'cm', min: -50, max: 50, step: 2, defaultValue: 24 },
    { id: 'objDistCm', symbol: 'd', label: 'Buyumgacha masofa', unit: 'cm', min: 6, max: 60, step: 1, defaultValue: 36 },
    { id: 'objHeightCm', symbol: 'h', label: 'Buyum balandligi', unit: 'cm', min: 2, max: 10, step: 0.5, defaultValue: 4 },
  ],
  thin_lens_optics: [
    { id: 'focalCm', symbol: 'F', label: 'Fokus masofasi (+yig‘uvchi, −sochuvchi)', unit: 'cm', min: -25, max: 25, step: 1, defaultValue: 12 },
    { id: 'objDistCm', symbol: 'd', label: 'Buyumgacha masofa', unit: 'cm', min: 6, max: 60, step: 1, defaultValue: 24 },
    { id: 'objHeightCm', symbol: 'h', label: 'Buyum balandligi', unit: 'cm', min: 2, max: 10, step: 0.5, defaultValue: 4 },
  ],
  double_slit_interference: [
    { id: 'lambdaNm', symbol: 'λ', label: 'Yorug‘lik to‘lqin uzunligi', unit: 'nm', min: 400, max: 700, step: 10, defaultValue: 550 },
    { id: 'slitMm', symbol: 'd', label: 'Tirqishlar orasi', unit: 'mm', min: 0.1, max: 1.0, step: 0.05, defaultValue: 0.25 },
    { id: 'screenM', symbol: 'L', label: 'Ekrangacha masofa', unit: 'm', min: 0.5, max: 3.0, step: 0.1, defaultValue: 1.5 },
  ],
  polarization_malus: [
    { id: 'theta', symbol: 'θ', label: 'Analizator burilish burchagi', unit: '°', min: 0, max: 180, step: 5, defaultValue: 45 },
    { id: 'I0', symbol: 'I_0', label: 'Qutblangan nur intensivligi', unit: 'W/m²', min: 20, max: 200, step: 10, defaultValue: 100 },
  ],
  relativistic_kinematics: [
    { id: 'beta', symbol: 'β', label: 'Tezlik ulushi (v/c)', unit: 'c', min: 0, max: 0.98, step: 0.02, defaultValue: 0.6 },
    { id: 'dt0', symbol: 'Δt_0', label: 'Xususiy vaqt oralig‘i', unit: 's', min: 1, max: 20, step: 1, defaultValue: 10 },
    { id: 'l0', symbol: 'l_0', label: 'Xususiy uzunlik', unit: 'm', min: 10, max: 100, step: 5, defaultValue: 50 },
  ],
  relativistic_energy: [
    { id: 'beta', symbol: 'β', label: 'Zarracha tezligi (v/c)', unit: 'c', min: 0, max: 0.98, step: 0.02, defaultValue: 0.8 },
    { id: 'E0', symbol: 'E_0', label: 'Tinchlikdagi energiya (mc²)', unit: 'MeV', min: 0.5, max: 50, step: 0.5, defaultValue: 10 },
  ],
  photoelectric_effect: [
    { id: 'lambda', symbol: 'λ', label: 'Tushuvchi nur to‘lqin uzunligi', unit: 'nm', min: 200, max: 700, step: 10, defaultValue: 350 },
    { id: 'workFn', symbol: 'A_ch', label: 'Katod chiqish ishi', unit: 'eV', min: 1.8, max: 4.8, step: 0.1, defaultValue: 2.3 },
    { id: 'intensity', symbol: 'J', label: 'Yorug‘lik intensivligi', unit: '%', min: 10, max: 100, step: 10, defaultValue: 60 },
  ],
  bohr_atom_levels: [
    { id: 'nHigh', symbol: 'n_2', label: 'Yuqori energetik sath', unit: '', min: 2, max: 6, step: 1, defaultValue: 3 },
    { id: 'nLow', symbol: 'n_1', label: 'Quyi energetik sath', unit: '', min: 1, max: 5, step: 1, defaultValue: 2 },
    { id: 'mode', symbol: 'M', label: 'Jarayon (0=nurlanish, 1=yutilish)', unit: '', min: 0, max: 1, step: 1, defaultValue: 0 },
  ],
  radioactive_decay: [
    { id: 'N0', symbol: 'N_0', label: 'Boshlang‘ich radioaktiv yadrolar', unit: 'ta', min: 100, max: 1000, step: 50, defaultValue: 800 },
    { id: 'halfLife', symbol: 'T_½', label: 'Yarim yemirilish davri', unit: 'soat', min: 1, max: 20, step: 1, defaultValue: 5 },
    { id: 'timeH', symbol: 't', label: 'Kuzatuv vaqti', unit: 'soat', min: 0, max: 60, step: 1, defaultValue: 15 },
  ],
  nuclear_fission_fusion: [
    { id: 'rodPct', symbol: 'u', label: 'Boshqaruv sterjenlari tushirilishi', unit: '%', min: 0, max: 100, step: 5, defaultValue: 50 },
    { id: 'fuelMassG', symbol: 'm', label: 'Uran-235 faol massasi', unit: 'g', min: 0.5, max: 10, step: 0.5, defaultValue: 2.35 },
    { id: 'generations', symbol: 'n', label: 'Bo‘linish avlodlari soni', unit: 'ta', min: 1, max: 10, step: 1, defaultValue: 6 },
  ],
};

export function getDefaultSliders(simKind: PhysicsSimKind): PhysicsSliderSpec[] {
  return SLIDER_CATALOG[simKind];
}

export function getDefaultPhysicsParams(simKind: PhysicsSimKind): Record<string, number> {
  return Object.fromEntries(SLIDER_CATALOG[simKind].map((s) => [s.id, s.defaultValue]));
}

export function evaluatePhysicsSimulation(
  simKind: PhysicsSimKind,
  rawParams: Record<string, number>,
  timeSeconds = 0,
): PhysicsSimulationOutput {
  const defaults = getDefaultPhysicsParams(simKind);
  const p = (key: string) => (Number.isFinite(rawParams[key]) ? rawParams[key] : defaults[key] ?? 0);
  const t = Math.max(0, Number.isFinite(timeSeconds) ? timeSeconds : 0);

  switch (simKind) {
    case 'measurement_si': {
      const lengthM = p('lengthCm') / 100;
      const timeS = p('timeMin') * 60;
      const massKg = p('massG') / 1000;
      const avgSpeed = lengthM / Math.max(timeS, 1);
      const weightN = massKg * 10;
      return {
        simKind,
        timeSeconds: t,
        readouts: [
          readout('L_SI', 'Uzunlik (SI)', lengthM, 'm', 3, true),
          readout('t_SI', 'Vaqt (SI)', timeS, 's', 1),
          readout('m_SI', 'Massa (SI)', massKg, 'kg', 3, true),
          readout('v', 'O‘rtacha tezlik', avgSpeed, 'm/s', 4),
          readout('P', 'Og‘irlik (g=10)', weightN, 'N', 2),
        ],
        graph: buildGraph(
          'SI birlikka o‘tkazish: L(sm) → L(m)',
          'L (sm)',
          'L (m)',
          0,
          250,
          sampleCurve(0, 250, 20, (cm) => cm / 100),
          { x: p('lengthCm'), y: lengthM, label: `${fmt(lengthM, 2)} m` },
        ),
        statusBanner: {
          tone: 'indigo',
          text: `SI asosiy birliklari: ${fmt(lengthM, 2)} m · ${fmt(timeS, 0)} s · ${fmt(massKg, 2)} kg`,
        },
        scene: { lengthM, timeS, massKg, avgSpeed, rulerRatio: p('lengthCm') / 250 },
      };
    }

    case 'measurement_error': {
      const L0 = p('trueLengthMm');
      const stepMm = Math.max(0.1, p('scaleStepMm'));
      const N = Math.max(1, Math.round(p('trials')));
      const absErr = stepMm / 2;
      // Statistical reduction of random component + instrument floor
      const effectiveErr = absErr / Math.sqrt(N / 3);
      const relErrPct = (absErr / Math.max(L0, 1)) * 100;
      return {
        simKind,
        timeSeconds: t,
        readouts: [
          readout('L̄', 'O‘rtacha qiymat', L0, 'mm', 2),
          readout('ΔL', 'Absolyut xatolik', absErr, 'mm', 2, true),
          readout('ε', 'Nisbiy xatolik', relErrPct, '%', 2, true),
          readout('σ_N', 'Takroriy aniqlik', effectiveErr, 'mm', 3),
        ],
        graph: buildGraph(
          'Nisbiy xatolik ε(L) = (ΔL / L) · 100%',
          'L (mm)',
          'ε (%)',
          20,
          120,
          sampleCurve(20, 120, 25, (L) => (absErr / L) * 100),
          { x: L0, y: relErrPct, label: `ε = ${fmt(relErrPct, 2)}%` },
        ),
        statusBanner: {
          tone: relErrPct <= 2 ? 'emerald' : 'amber',
          text: `Yozuv standarti: L = (${fmt(L0, 1)} ± ${fmt(absErr, 2)}) mm, ε = ${fmt(relErrPct, 2)}%`,
        },
        scene: { L0, absErr, relErrPct, N },
      };
    }

    case 'vector_addition': {
      const A = p('a');
      const B = p('b');
      const thetaDeg = p('theta');
      const rad = (thetaDeg * Math.PI) / 180;
      const Rx = A + B * Math.cos(rad);
      const Ry = B * Math.sin(rad);
      const R = Math.sqrt(Rx * Rx + Ry * Ry);
      const phiDeg = (Math.atan2(Ry, Rx) * 180) / Math.PI;
      return {
        simKind,
        timeSeconds: t,
        readouts: [
          readout('R', 'Natijaviy vektor |A+B|', R, 'N', 2, true),
          readout('R_x', 'X o‘qdagi proyeksiya', Rx, 'N', 2),
          readout('R_y', 'Y o‘qdagi proyeksiya', Ry, 'N', 2),
          readout('φ', 'Yo‘nalish burchagi', phiDeg, '°', 1),
        ],
        graph: buildGraph(
          'Natijaviy vektor moduli R(θ)',
          'θ (°)',
          'R (N)',
          0,
          180,
          sampleCurve(0, 180, 36, (deg) => {
            const r = (deg * Math.PI) / 180;
            return Math.sqrt(A * A + B * B + 2 * A * B * Math.cos(r));
          }),
          { x: thetaDeg, y: R, label: `R = ${fmt(R, 2)} N` },
          { yMinOverride: 0 },
        ),
        statusBanner: {
          tone: 'indigo',
          text: `Chegaralar: |A − B| = ${fmt(Math.abs(A - B))} N ≤ R ≤ A + B = ${fmt(A + B)} N`,
        },
        scene: { A, B, thetaDeg, Rx, Ry, R, phiDeg },
      };
    }

    case 'motion_graphs': {
      const x0 = p('x0');
      const v = p('v');
      const T = Math.max(1, p('duration'));
      const tCur = t > 0 ? Math.min(t % (T + 0.5), T) : T;
      const xCur = x0 + v * tCur;
      const dx = v * tCur;
      const pathS = Math.abs(v) * tCur;
      return {
        simKind,
        timeSeconds: t,
        readouts: [
          readout('x(t)', 'Joriy koordinata', xCur, 'm', 2, true),
          readout('Δx', 'Ko‘chish proyeksiyasi', dx, 'm', 2),
          readout('s', 'Bosib o‘tilgan yo‘l', pathS, 'm', 2, true),
          readout('k', 'x(t) qiyaligi (tezlik)', v, 'm/s', 2),
        ],
        graph: buildGraph(
          'Koordinata grafigi x(t) = x₀ + v·t',
          't (s)',
          'x (m)',
          0,
          T,
          sampleCurve(0, T, 20, (tau) => x0 + v * tau),
          { x: tCur, y: xCur, label: `x(${fmt(tCur, 1)}s) = ${fmt(xCur, 1)} m` },
        ),
        statusBanner: {
          tone: v >= 0 ? 'emerald' : 'amber',
          text: v >= 0 ? 'Musbat qiyalik: jism OX o‘qi yo‘nalishida harakatlanmoqda.' : 'Manfiy qiyalik: jism OX o‘qiga qarama-qarshi harakatlanmoqda.',
        },
        scene: { x0, v, tCur, T, xCur, dx },
      };
    }

    case 'kinematics_1d': {
      const v0 = p('v0');
      const a = p('a');
      const tMax = Math.max(1, p('tMax'));
      const tCur = t > 0 ? Math.min(t % (tMax + 0.5), tMax) : tMax;
      const vCur = v0 + a * tCur;
      const xCur = v0 * tCur + 0.5 * a * tCur * tCur;
      return {
        simKind,
        timeSeconds: t,
        readouts: [
          readout('x(t)', 'Ko‘chish x(t)', xCur, 'm', 2, true),
          readout('v(t)', 'Oniy tezlik v(t)', vCur, 'm/s', 2, true),
          readout('a', 'Tezlanish', a, 'm/s²', 2),
          readout('v_o‘rt', 'O‘rtacha tezlik', (v0 + vCur) / 2, 'm/s', 2),
        ],
        graph: buildGraph(
          'Tekis o‘zgaruvchan harakat: x(t) = v₀t + ½at²',
          't (s)',
          'x (m)',
          0,
          tMax,
          sampleCurve(0, tMax, 25, (tau) => v0 * tau + 0.5 * a * tau * tau),
          { x: tCur, y: xCur, label: `${fmt(xCur, 1)} m` },
        ),
        statusBanner: {
          tone: Math.abs(a) < 1e-6 ? 'indigo' : vCur * a > 1e-6 ? 'emerald' : 'amber',
          text:
            Math.abs(a) < 1e-6
              ? 'a = 0: tekis to‘g‘ri chiziqli harakat (tezlik o‘zgarmas).'
              : vCur * a > 1e-6
                ? 'Tezlanuvchan harakat: tezlik va tezlanish yo‘nalishi mos, tezlik moduli ortmoqda.'
                : vCur * a < -1e-6
                  ? 'Sekinlanuvchan harakat: tezlik va tezlanish qarama-qarshi, tormozlanish yuz bermoqda.'
                  : 'Oniy to‘xtash (burilish) nuqtasi: v(t) = 0 m/s, ammo tezlanish a ≠ 0.',
        },
        scene: { v0, a, tMax, tCur, vCur, xCur },
      };
    }

    case 'projectile_freefall': {
      const v0 = p('v0');
      const alpha = p('alpha');
      const g = Math.max(0.5, p('g'));
      const rad = (alpha * Math.PI) / 180;
      const v0x = v0 * Math.cos(rad);
      const v0y = v0 * Math.sin(rad);
      const tFlight = (2 * v0y) / g;
      const hMax = (v0y * v0y) / (2 * g);
      const rangeL = v0x * tFlight;
      const tCur = t > 0 ? Math.min(t % (tFlight + 0.4), tFlight) : tFlight * 0.5;
      const xCur = v0x * tCur;
      const yCur = Math.max(0, v0y * tCur - 0.5 * g * tCur * tCur);
      const vyCur = v0y - g * tCur;
      const xSpan = Math.max(rangeL, 5);
      return {
        simKind,
        timeSeconds: t,
        readouts: [
          readout('H_max', 'Maksimal balandlik', hMax, 'm', 2, true),
          readout('L', 'Uchish uzoqligi', rangeL, 'm', 2, true),
          readout('t_uch', 'Uchish vaqti', tFlight, 's', 2),
          readout('v_x', 'Gorizontal tezlik', v0x, 'm/s', 2),
          readout('v_y', 'Joriy vertikal tezlik', vyCur, 'm/s', 2),
        ],
        graph: buildGraph(
          'Uchish trayektoriyasi y(x)',
          'x (m)',
          'y (m)',
          0,
          xSpan,
          sampleCurve(0, Math.max(rangeL, 0.01), 30, (x) => {
            if (v0x < 1e-4) return 0;
            const tau = x / v0x;
            return Math.max(0, v0y * tau - 0.5 * g * tau * tau);
          }),
          { x: xCur, y: yCur, label: `(${fmt(xCur, 1)}; ${fmt(yCur, 1)}) m` },
          { yMinOverride: 0, yMaxOverride: Math.max(hMax * 1.15, 2) },
        ),
        statusBanner: {
          tone: alpha === 45 ? 'emerald' : 'indigo',
          text: alpha === 45 ? 'α = 45°: bir xil v₀ uchun gorizontal uchish uzoqligi maksimal!' : alpha === 90 ? 'α = 90°: vertikal yuqoriga otilgan jism (L = 0).' : `Trayektoriya parabolasi: v_x = ${fmt(v0x, 1)} m/s o‘zgarmas.`,
        },
        scene: { v0, alpha, g, hMax, rangeL, tFlight, xCur, yCur, v0x, vyCur },
      };
    }

    case 'newton_dynamics': {
      const F = p('F');
      const m = Math.max(0.5, p('m'));
      const mu = Math.max(0, p('mu'));
      const N = m * 10;
      const fMax = mu * N;
      const fActual = F <= fMax ? F : fMax;
      const fNet = Math.max(0, F - fMax);
      const a = fNet / m;
      const tCur = t % 4;
      const xDisp = 0.5 * a * tCur * tCur;
      return {
        simKind,
        timeSeconds: t,
        readouts: [
          readout('a', 'Tezlanish', a, 'm/s²', 2, true),
          readout('F_nat', 'Natijaviy kuch', fNet, 'N', 2, true),
          readout('f', 'Ishqalanish kuchi', fActual, 'N', 2),
          readout('N', 'Tayanch reaksiyasi', N, 'N', 1),
        ],
        graph: buildGraph(
          'Tezlanishning tortish kuchiga bog‘liqligi a(F)',
          'F (N)',
          'a (m/s²)',
          0,
          60,
          sampleCurve(0, 60, 30, (force) => Math.max(0, force - fMax) / m),
          { x: F, y: a, label: `a = ${fmt(a, 2)} m/s²` },
          { yMinOverride: 0 },
        ),
        statusBanner: {
          tone: a > 0 ? 'emerald' : 'amber',
          text: a > 0 ? `F > f_max (${fmt(fMax, 1)} N): jism a = ${fmt(a, 2)} m/s² tezlanish bilan harakatlanmoqda.` : `F ≤ f_max (${fmt(fMax, 1)} N): tinchlikdagi ishqalanish kuchni muvozanatladi (a = 0).`,
        },
        scene: { F, m, mu, N, fActual, fMax, a, xDisp },
      };
    }

    case 'energy_skate_ramp': {
      const m = Math.max(0.5, p('m'));
      const h0 = Math.max(0.5, p('h0'));
      const damp = Math.max(0, p('damping'));
      const g = 10;
      const eTotal = m * g * h0;
      const phase = t > 0 ? t : 1.0;
      const lossRatio = damp > 0 ? 1 - Math.exp(-damp * phase) : 0;
      const qHeat = eTotal * Math.min(0.95, lossRatio);
      const eMech = eTotal - qHeat;
      const osc = Math.cos(1.6 * phase);
      const hCur = (eMech / (m * g)) * (osc * osc);
      const ep = m * g * hCur;
      const ek = Math.max(0, eMech - ep);
      const vCur = Math.sqrt((2 * ek) / m);
      return {
        simKind,
        timeSeconds: t,
        readouts: [
          readout('E_to‘la', 'To‘la energiya', eTotal, 'J', 1),
          readout('E_p', 'Potensial energiya', ep, 'J', 1, true),
          readout('E_k', 'Kinetik energiya', ek, 'J', 1, true),
          readout('Q_iss', 'Ajralgan issiqlik', qHeat, 'J', 1),
          readout('v', 'Oniy tezlik', vCur, 'm/s', 2),
        ],
        graph: buildGraph(
          'Energiya aylanishi: E_p(h) va E_k(h)',
          'h (m)',
          'E (J)',
          0,
          h0,
          sampleCurve(0, h0, 20, (h) => m * g * h),
          { x: hCur, y: ep, label: `E_p = ${fmt(ep, 1)} J` },
          {
            yMinOverride: 0,
            secondaryPoints: sampleCurve(0, h0, 20, (h) => Math.max(0, eMech - m * g * h)),
            secondaryLabel: 'E_k (J)',
          },
        ),
        statusBanner: {
          tone: damp === 0 ? 'emerald' : 'amber',
          text: damp === 0 ? 'Konservativ tizim: E_k + E_p = const (mexanik energiya to‘liq saqlanadi).' : 'Ishqalanish tufayli mexanik energiyaning bir qismi ichki energiyaga (Q) aylanmoqda.',
        },
        scene: { m, h0, hCur, eTotal, ep, ek, qHeat, osc },
      };
    }

    case 'momentum_collisions': {
      const m1 = Math.max(0.5, p('m1'));
      const m2 = Math.max(0.5, p('m2'));
      const e = Math.min(1, Math.max(0, p('e')));
      const v10 = 6;
      const v20 = -2;
      const p0 = m1 * v10 + m2 * v20;
      const v1f = (p0 - m2 * e * (v10 - v20)) / (m1 + m2);
      const v2f = (p0 + m1 * e * (v10 - v20)) / (m1 + m2);
      const p1 = m1 * v1f + m2 * v2f;
      const ek0 = 0.5 * m1 * v10 * v10 + 0.5 * m2 * v20 * v20;
      const ek1 = 0.5 * m1 * v1f * v1f + 0.5 * m2 * v2f * v2f;
      const dEk = Math.max(0, ek0 - ek1);
      const collided = (t % 4) >= 1.6;
      return {
        simKind,
        timeSeconds: t,
        readouts: [
          readout('p_0', 'To‘qnashuvdan oldingi impuls', p0, 'kg·m/s', 2, true),
          readout('p_1', 'To‘qnashuvdan keyingi impuls', p1, 'kg·m/s', 2, true),
          readout('v_1\'', '1-aravacha keyingi tezligi', v1f, 'm/s', 2),
          readout('v_2\'', '2-aravacha keyingi tezligi', v2f, 'm/s', 2),
          readout('ΔE_k', 'Yo‘qolgan kinetik energiya', dEk, 'J', 2),
        ],
        graph: buildGraph(
          'Elastiklik e ga ko‘ra yo‘qolgan kinetik energiya ΔE_k(e)',
          'e',
          'ΔE_k (J)',
          0,
          1,
          sampleCurve(0, 1, 20, (rest) => {
            const u1 = (p0 - m2 * rest * (v10 - v20)) / (m1 + m2);
            const u2 = (p0 + m1 * rest * (v10 - v20)) / (m1 + m2);
            return Math.max(0, ek0 - (0.5 * m1 * u1 * u1 + 0.5 * m2 * u2 * u2));
          }),
          { x: e, y: dEk, label: `ΔE_k = ${fmt(dEk, 1)} J` },
          { yMinOverride: 0 },
        ),
        statusBanner: {
          tone: 'emerald',
          text: e === 1 ? 'Mutlaqo elastik to‘qnashuv: impuls ham, kinetik energiya ham saqlanadi!' : e === 0 ? 'Mutlaqo noelastik to‘qnashuv: aravachalar birlashib harakatlanadi, impuls saqlanadi.' : 'Qisman noelastik to‘qnashuv: to‘la impuls o‘zgarmaydi (p₀ = p₁).',
        },
        scene: { m1, m2, e, v10, v20, v1f, v2f, collided, phase: t % 4 },
      };
    }

    case 'buoyancy_archimedes': {
      const rhoObj = p('rhoObj');
      const rhoFluid = Math.max(100, p('rhoFluid'));
      const volM3 = p('volumeL') / 1000;
      const g = 10;
      const fg = rhoObj * volM3 * g;
      const floats = rhoObj <= rhoFluid;
      const subRatio = floats ? rhoObj / rhoFluid : 1;
      const fa = rhoFluid * (volM3 * subRatio) * g;
      const apparentWeight = Math.max(0, fg - fa);
      return {
        simKind,
        timeSeconds: t,
        readouts: [
          readout('F_g', 'Og‘irlik kuchi', fg, 'N', 2),
          readout('F_A', 'Arximed kuchi', fa, 'N', 2, true),
          readout('η_bot', 'Botgan qism ulushi', subRatio * 100, '%', 1, true),
          readout('P_suv', 'Suyuqlikdagi vazn', apparentWeight, 'N', 2),
        ],
        graph: buildGraph(
          'Botish ulushi η_bot(ρ_j) (%)',
          'ρ_j (kg/m³)',
          'Botish (%)',
          200,
          3000,
          sampleCurve(200, 3000, 28, (ro) => Math.min(100, (ro / rhoFluid) * 100)),
          { x: rhoObj, y: subRatio * 100, label: `${fmt(subRatio * 100, 1)}%` },
          { yMinOverride: 0, yMaxOverride: 105 },
        ),
        statusBanner: {
          tone: floats ? 'emerald' : 'amber',
          text: rhoObj < rhoFluid ? `ρ_j < ρ_s: jism suyuqlik sirtida suzadi (${fmt(subRatio * 100, 1)}% qismi botgan).` : rhoObj === rhoFluid ? 'ρ_j = ρ_s: jism suyuqlik ichida muallaq muvozanatda turadi.' : `ρ_j > ρ_s: jism idish tubiga cho‘kadi, dinamometr ${fmt(apparentWeight, 1)} N ko‘rsatadi.`,
        },
        scene: { rhoObj, rhoFluid, subRatio, floats, fg, fa, apparentWeight },
      };
    }

    case 'kinetic_gas_particles': {
      const nu = p('moles');
      const T = p('tempK');
      const volM3 = Math.max(0.001, p('volumeL') / 1000);
      const R = 8.31;
      const pKpa = (nu * R * T) / volM3 / 1000;
      const vRms = Math.sqrt((3 * R * T) / 0.028); // Nitrogen M = 0.028 kg/mol
      const ekAvgZ = 1.5 * 1.38e-23 * T * 1e21; // in zJ (10^-21 J)
      return {
        simKind,
        timeSeconds: t,
        readouts: [
          readout('p', 'Gaz bosimi', pKpa, 'kPa', 1, true),
          readout('v_kv', 'O‘rtacha kvadratik tezlik (N₂)', vRms, 'm/s', 0, true),
          readout('Ē_k', 'Molekula o‘rtacha E_k', ekAvgZ, 'zJ', 2),
          readout('T', 'Absolyut harorat', T, 'K', 0),
        ],
        graph: buildGraph(
          'Bosimning haroratga bog‘liqligi p(T) (V = const)',
          'T (K)',
          'p (kPa)',
          150,
          600,
          sampleCurve(150, 600, 25, (temp) => (nu * R * temp) / volM3 / 1000),
          { x: T, y: pKpa, label: `${fmt(pKpa, 1)} kPa` },
          { yMinOverride: 0 },
        ),
        statusBanner: {
          tone: 'indigo',
          text: `Temperatura ortsa molekulalar tezligi √T ga, bosim esa T ga to‘g‘ri proporsional ortadi.`,
        },
        scene: { nu, T, volumeL: p('volumeL'), pKpa, vRms, phase: t },
      };
    }

    case 'ideal_gas_laws': {
      const volumeL = Math.max(1, p('volumeL'));
      const T = p('tempK');
      const nu = p('moles');
      const R = 8.31;
      const pKpa = (nu * R * T) / (volumeL / 1000) / 1000;
      const internalEnergyKj = 1.5 * nu * R * T / 1000;
      return {
        simKind,
        timeSeconds: t,
        readouts: [
          readout('p', 'Gaz bosimi', pKpa, 'kPa', 1, true),
          readout('V', 'Gaz hajmi', volumeL, 'L', 1),
          readout('p·V', 'p·V ko‘paytmasi (νRT)', (nu * R * T) / 1000, 'kJ', 2, true),
          readout('U', 'Bir atomli gaz ichki energiyasi', internalEnergyKj, 'kJ', 2),
        ],
        graph: buildGraph(
          'Izoterma grafigi p(V) = νRT / V',
          'V (L)',
          'p (kPa)',
          2,
          20,
          sampleCurve(2, 20, 30, (vL) => (nu * R * T) / (vL / 1000) / 1000),
          { x: volumeL, y: pKpa, label: `(${fmt(volumeL, 1)} L; ${fmt(pKpa, 0)} kPa)` },
          { yMinOverride: 0 },
        ),
        statusBanner: {
          tone: 'indigo',
          text: 'Boyl–Mariott izotermasi: T = const bo‘lganda hajm kichraysa bosim giperbola bo‘yicha ortadi.',
        },
        scene: { volumeL, T, nu, pKpa, pistonRatio: volumeL / 20 },
      };
    }

    case 'calorimetry_heating': {
      const m = p('massKg');
      const Pkw = Math.max(0.2, p('powerKw'));
      const t0 = p('t0C');
      const cIce = 2.1; // kJ/(kg·°C)
      const lambdaIce = 330; // kJ/kg
      const cWater = 4.2; // kJ/(kg·°C)
      const qIce = t0 < 0 ? m * cIce * (0 - t0) : 0;
      const qMelt = t0 < 0 ? m * lambdaIce : 0;
      const startWaterT = Math.max(0, t0);
      const qWater = m * cWater * (100 - startWaterT);
      const qTotalKj = qIce + qMelt + qWater;
      const totalTimeS = qTotalKj / Pkw;

      const tempAtQ = (qKj: number): number => {
        if (t0 < 0) {
          if (qKj <= qIce) return t0 + qKj / (m * cIce);
          if (qKj <= qIce + qMelt) return 0;
          const rem = qKj - qIce - qMelt;
          return Math.min(100, rem / (m * cWater));
        }
        return Math.min(100, t0 + qKj / (m * cWater));
      };
      const qActive = t > 0 ? Math.min((t * 35) % (qTotalKj + 20), qTotalKj) : qTotalKj * 0.6;
      const tCurC = tempAtQ(qActive);
      return {
        simKind,
        timeSeconds: t,
        readouts: [
          readout('Q_jami', '100°C gacha to‘liq issiqlik', qTotalKj, 'kJ', 1, true),
          readout('τ', 'Qaynashgacha vaqt', totalTimeS, 's', 0, true),
          readout('t_jor', 'Joriy harorat', tCurC, '°C', 1),
          readout('Q_erish', 'Muz erish issiqligi', qMelt, 'kJ', 1),
        ],
        graph: buildGraph(
          'Isish va fazaviy o‘tish grafigi t(Q)',
          'Q (kJ)',
          't (°C)',
          0,
          Math.max(qTotalKj, 10),
          sampleCurve(0, Math.max(qTotalKj, 10), 40, tempAtQ),
          { x: qActive, y: tCurC, label: `${fmt(tCurC, 1)} °C` },
        ),
        statusBanner: {
          tone: t0 < 0 && qActive > qIce && qActive < qIce + qMelt ? 'amber' : 'emerald',
          text: t0 < 0 ? '0°C dagi gorizontal pog‘ona — muz eriyotgan vaqtda harorat o‘zgarmasligini ko‘rsatadi!' : 'Suv solishtirma issiqlik sig‘imi c = 4200 J/(kg·°C) bo‘yicha chiziqli isimoqda.',
        },
        scene: { m, Pkw, t0, tCurC, qActive, qTotalKj },
      };
    }

    case 'thermodynamic_engine': {
      const T1 = Math.max(400, p('T1'));
      const T2 = Math.min(T1 - 10, p('T2'));
      const Q1 = p('Q1');
      const eta = ((T1 - T2) / T1) * 100;
      const A = (eta / 100) * Q1;
      const Q2 = Q1 - A;
      return {
        simKind,
        timeSeconds: t,
        readouts: [
          readout('η_max', 'Karno FIKi', eta, '%', 1, true),
          readout('A', 'Foydali mexanik ish', A, 'kJ', 2, true),
          readout('Q_2', 'Sovitkichga berilgan issiqlik', Q2, 'kJ', 2),
          readout('ΔT', 'Haroratlar farqi', T1 - T2, 'K', 0),
        ],
        graph: buildGraph(
          'Karno sikli FIKi η(T₁) (%)',
          'T₁ (K)',
          'η (%)',
          400,
          1000,
          sampleCurve(400, 1000, 25, (hot) => ((hot - T2) / hot) * 100),
          { x: T1, y: eta, label: `η = ${fmt(eta, 1)}%` },
          { yMinOverride: 0, yMaxOverride: 100 },
        ),
        statusBanner: {
          tone: 'indigo',
          text: `Energiya balansi: Q₁ (${fmt(Q1, 1)} kJ) = A (${fmt(A, 1)} kJ) + Q₂ (${fmt(Q2, 1)} kJ). FIK 100% ga tusha olmaydi (T₂ > 0 K).`,
        },
        scene: { T1, T2, Q1, A, Q2, eta, phase: t },
      };
    }

    case 'coulomb_electric_field': {
      const q1 = p('q1');
      const q2 = p('q2');
      const rM = Math.max(0.02, p('distCm') / 100);
      const k = 9e9;
      const forceN = (k * Math.abs(q1 * 1e-6 * q2 * 1e-6)) / (rM * rM);
      const fieldE1 = (k * Math.abs(q1 * 1e-6)) / (rM * rM) / 1000; // kV/m
      const attractive = q1 * q2 < 0;
      return {
        simKind,
        timeSeconds: t,
        readouts: [
          readout('F', 'Kulon o‘zaro ta’sir kuchi', forceN, 'N', 2, true),
          readout('E_1', 'q₁ maydon kuchlanganligi', fieldE1, 'kV/m', 1, true),
          readout('r', 'Masofa (SI)', rM, 'm', 2),
        ],
        graph: buildGraph(
          'Kulon kuchi F(r) ~ 1/r²',
          'r (sm)',
          'F (N)',
          5,
          50,
          sampleCurve(5, 50, 30, (cm) => {
            const rm = cm / 100;
            return (k * Math.abs(q1 * 1e-6 * q2 * 1e-6)) / (rm * rm);
          }),
          { x: p('distCm'), y: forceN, label: `${fmt(forceN, 2)} N` },
          { yMinOverride: 0 },
        ),
        statusBanner: {
          tone: q1 === 0 || q2 === 0 ? 'amber' : attractive ? 'emerald' : 'rose',
          text: q1 === 0 || q2 === 0 ? 'Zaryadlardan biri 0 bo‘lsa Kulon kuchi F = 0 N.' : attractive ? 'Har xil ishorali zaryadlar bir-birini tortadi.' : 'Bir xil ishorali zaryadlar bir-biridan itariladi.',
        },
        scene: { q1, q2, distCm: p('distCm'), forceN, attractive },
      };
    }

    case 'capacitor_lab': {
      const areaM2 = p('areaCm2') * 1e-4;
      const dM = Math.max(0.0005, p('gapMm') * 1e-3);
      const U = p('voltageV');
      const eps0 = 8.85e-12;
      const eps = 2; // dielectric mica/paper preview
      const capPf = ((eps0 * eps * areaM2) / dM) * 1e12;
      const chargeNc = (capPf * 1e-12 * U) * 1e9;
      const fieldKvm = U / dM / 1000;
      const energyUj = 0.5 * (capPf * 1e-12) * U * U * 1e6;
      return {
        simKind,
        timeSeconds: t,
        readouts: [
          readout('C', 'Elektr sig‘imi (ε=2)', capPf, 'pF', 1, true),
          readout('q', 'To‘plangan zaryad', chargeNc, 'nC', 2),
          readout('E', 'Maydon kuchlanganligi', fieldKvm, 'kV/m', 1),
          readout('W_e', 'Elektr maydon energiyasi', energyUj, 'μJ', 3, true),
        ],
        graph: buildGraph(
          'Kondensator energiyasi W(U) = ½CU²',
          'U (V)',
          'W (μJ)',
          10,
          200,
          sampleCurve(10, 200, 25, (v) => 0.5 * (capPf * 1e-12) * v * v * 1e6),
          { x: U, y: energyUj, label: `${fmt(energyUj, 3)} μJ` },
          { yMinOverride: 0 },
        ),
        statusBanner: {
          tone: 'indigo',
          text: 'Yassi kondensator sig‘imi qoplama yuzi S ga to‘g‘ri, oraliq masofa d ga teskari proporsional.',
        },
        scene: { areaCm2: p('areaCm2'), gapMm: p('gapMm'), U, capPf, energyUj },
      };
    }

    case 'ohm_circuit_lab': {
      const emf = p('emf');
      const R = Math.max(0.5, p('R'));
      const r = Math.max(0.1, p('r'));
      const I = emf / (R + r);
      const U = I * R;
      const P = I * I * R;
      const eta = (R / (R + r)) * 100;
      return {
        simKind,
        timeSeconds: t,
        readouts: [
          readout('I', 'Zanjirdagi tok kuchi', I, 'A', 2, true),
          readout('U', 'Qismlardagi kuchlanish', U, 'V', 2, true),
          readout('P', 'Tashqi foydali quvvat', P, 'W', 2),
          readout('η', 'Zanjir FIKi', eta, '%', 1),
        ],
        graph: buildGraph(
          'Tashqi quvvat P(R) — R = r da maksimum!',
          'R (Ω)',
          'P (W)',
          0.5,
          20,
          sampleCurve(0.5, 20, 35, (res) => {
            const cur = emf / (res + r);
            return cur * cur * res;
          }),
          { x: R, y: P, label: `P = ${fmt(P, 2)} W` },
          { yMinOverride: 0 },
        ),
        statusBanner: {
          tone: Math.abs(R - r) < 0.25 ? 'emerald' : 'indigo',
          text: Math.abs(R - r) < 0.25 ? `R = r (${fmt(r, 1)} Ω): tashqi zanjirda maksimal foydali quvvat ajralmoqda!` : `To‘la zanjir uchun Om qonuni: ℰ = U (${fmt(U, 1)} V) + I·r (${fmt(I * r, 1)} V).`,
        },
        scene: { emf, R, r, I, U, P, phase: t },
      };
    }

    case 'series_parallel_circuits': {
      const R1 = Math.max(1, p('R1'));
      const R2 = Math.max(1, p('R2'));
      const parallel = Math.round(p('mode')) === 1;
      const U = 12;
      const Req = parallel ? (R1 * R2) / (R1 + R2) : R1 + R2;
      const I = U / Req;
      const I1 = parallel ? U / R1 : I;
      const I2 = parallel ? U / R2 : I;
      const P = U * I;
      return {
        simKind,
        timeSeconds: t,
        readouts: [
          readout('R_um', 'Umumiy qarshilik', Req, 'Ω', 2, true),
          readout('I_um', 'Umumiy tok (U=12V)', I, 'A', 2, true),
          readout('I_1', '1-tarmoq toki', I1, 'A', 2),
          readout('I_2', '2-tarmoq toki', I2, 'A', 2),
          readout('P_um', 'Umumiy quvvat', P, 'W', 1),
        ],
        graph: buildGraph(
          parallel ? 'Parallel ulashda R_um(R₂)' : 'Ketma-ket ulashda R_um(R₂)',
          'R₂ (Ω)',
          'R_um (Ω)',
          2,
          20,
          sampleCurve(2, 20, 25, (r2) => (parallel ? (R1 * r2) / (R1 + r2) : R1 + r2)),
          { x: R2, y: Req, label: `R_um = ${fmt(Req, 2)} Ω` },
          { yMinOverride: 0 },
        ),
        statusBanner: {
          tone: parallel ? 'emerald' : 'indigo',
          text: parallel ? 'Parallel ulash: kuchlanish bir xil (U₁ = U₂ = 12 V), umumiy qarshilik eng kichik qarshilikdan ham kichik!' : 'Ketma-ket ulash: tok kuchi bir xil (I₁ = I₂), kuchlanishlar qarshilikka mos taqsimlanadi.',
        },
        scene: { R1, R2, parallel, Req, I, I1, I2, P, phase: t },
      };
    }

    case 'magnetic_induction': {
      const B = p('B');
      const N = p('turns');
      const omega = p('omega');
      const areaS = 0.01; // 100 cm^2 coil
      const phiMax = B * areaS;
      const emfMax = N * phiMax * omega;
      const phase = t > 0 ? omega * t : Math.PI / 2;
      const emfInst = emfMax * Math.sin(phase);
      const fluxInst = phiMax * Math.cos(phase);
      const period = (2 * Math.PI) / Math.max(omega, 0.5);
      return {
        simKind,
        timeSeconds: t,
        readouts: [
          readout('ℰ_max', 'Maksimal induksiya EYuKi', emfMax, 'V', 2, true),
          readout('ℰ(t)', 'Oniy induksiya EYuKi', emfInst, 'V', 2),
          readout('Φ_max', 'Maksimal magnit oqim', phiMax * 1000, 'mWb', 2, true),
          readout('Φ(t)', 'Joriy magnit oqim', fluxInst * 1000, 'mWb', 2),
        ],
        graph: buildGraph(
          'Faradey induksiya EYuKi ℰ(t) = N·B·S·ω·sin(ωt)',
          't (s)',
          'ℰ (V)',
          0,
          period,
          sampleCurve(0, period, 36, (tau) => emfMax * Math.sin(omega * tau)),
          { x: t % period, y: emfInst, label: `${fmt(emfInst, 1)} V` },
        ),
        statusBanner: {
          tone: 'indigo',
          text: 'Lens qoidasi: induksion tok o‘zini hosil qilayotgan magnit oqim o‘zgarishiga qarshilik ko‘rsatadi.',
        },
        scene: { B, N, omega, emfMax, emfInst, magnetPos: Math.cos(phase) },
      };
    }

    case 'harmonic_oscillator': {
      const m = Math.max(0.1, p('m'));
      const k = Math.max(1, p('k'));
      const ampM = p('ampCm') / 100;
      const omega = Math.sqrt(k / m);
      const period = (2 * Math.PI) / omega;
      const freq = 1 / period;
      const vMax = omega * ampM;
      const energy = 0.5 * k * ampM * ampM;
      const xCurCm = p('ampCm') * Math.cos(omega * t);
      return {
        simKind,
        timeSeconds: t,
        readouts: [
          readout('T', 'Tebranish davri', period, 's', 2, true),
          readout('f', 'Chastota', freq, 'Hz', 2),
          readout('ω', 'Siklik chastota', omega, 'rad/s', 2),
          readout('v_max', 'Maksimal tezlik', vMax, 'm/s', 2, true),
          readout('E', 'To‘la mexanik energiya', energy, 'J', 3),
        ],
        graph: buildGraph(
          'Garmonik tebranish grafigi x(t) = A·cos(ωt)',
          't (s)',
          'x (sm)',
          0,
          period * 2,
          sampleCurve(0, period * 2, 40, (tau) => p('ampCm') * Math.cos(omega * tau)),
          { x: t % (period * 2), y: xCurCm, label: `x = ${fmt(xCurCm, 1)} sm` },
        ),
        statusBanner: {
          tone: 'emerald',
          text: 'Prujinali mayatnik davri T = 2π√(m/k) amplitudaga bog‘liq emas!',
        },
        scene: { m, k, ampCm: p('ampCm'), omega, period, xCurCm },
      };
    }

    case 'resonance_damping': {
      const w0 = p('omega0');
      const w = p('omega');
      const beta = Math.max(0.1, p('beta'));
      const f0OverM = 10;
      const ampFn = (freq: number) =>
        f0OverM / Math.sqrt(Math.pow(w0 * w0 - freq * freq, 2) + 4 * beta * beta * freq * freq);
      const ampCur = ampFn(w);
      const wRes = w0 * w0 > 2 * beta * beta ? Math.max(0.5, Math.sqrt(w0 * w0 - 2 * beta * beta)) : 0.5;
      const ampPeak = ampFn(wRes);
      const inResonance = Math.abs(w - wRes) <= 0.5;
      return {
        simKind,
        timeSeconds: t,
        readouts: [
          readout('A(ω)', 'Majburiy tebranish amplitudasi', ampCur, 'sm', 2, true),
          readout('A_rez', 'Rezonans cho‘qqisi A_max', ampPeak, 'sm', 2, true),
          readout('ω/ω_0', 'Chastotalar nisbati', w / w0, '', 2),
        ],
        graph: buildGraph(
          'Rezonans egri chizig‘i A(ω)',
          'ω (rad/s)',
          'A (sm)',
          0.5,
          12,
          sampleCurve(0.5, 12, 45, ampFn),
          { x: w, y: ampCur, label: `A = ${fmt(ampCur, 2)} sm` },
          { yMinOverride: 0 },
        ),
        statusBanner: {
          tone: inResonance ? 'rose' : 'indigo',
          text: inResonance ? 'REZONANS! Majburlovchi kuch chastotasi xususiy chastotaga yaqinlashdi — amplituda keskin ortdi!' : 'Chastotalar farqi katta bo‘lganda majburiy tebranish amplitudasi kichik bo‘ladi.',
        },
        scene: { w0, w, beta, ampCur, inResonance, phase: w * t },
      };
    }

    case 'wave_propagation': {
      const f = Math.max(0.1, p('freq'));
      const v = p('speed');
      const ampCm = p('ampCm');
      const lambda = v / f;
      const period = 1 / f;
      const kWave = (2 * Math.PI) / lambda;
      const xProbe = lambda * 0.5;
      const yProbe = ampCm * Math.sin(2 * Math.PI * f * t - kWave * xProbe);
      return {
        simKind,
        timeSeconds: t,
        readouts: [
          readout('λ', 'To‘lqin uzunligi (v/f)', lambda, 'm', 2, true),
          readout('T', 'Tebranish davri', period, 's', 2),
          readout('v', 'Tarqalish tezligi', v, 'm/s', 1, true),
          readout('k', 'To‘lqin soni (2π/λ)', kWave, 'rad/m', 2),
        ],
        graph: buildGraph(
          'To‘lqin profili y(x) bir lahzadagi ko‘rinishi',
          'x (m)',
          'y (sm)',
          0,
          lambda * 2,
          sampleCurve(0, lambda * 2, 45, (x) => ampCm * Math.sin(2 * Math.PI * f * t - kWave * x)),
          { x: xProbe, y: yProbe, label: `λ = ${fmt(lambda, 2)} m` },
        ),
        statusBanner: {
          tone: 'indigo',
          text: 'To‘lqin moddani ko‘chirmaydi — muhit zarralari o‘z muvozanat vaziyati atrofida tebranib, energiya uzatadi.',
        },
        scene: { f, v, ampCm, lambda, phase: 2 * Math.PI * f * t },
      };
    }

    case 'lc_electromagnetic_wave': {
      const L = p('indMh') * 1e-3;
      const C = p('capUf') * 1e-6;
      const Um = p('umV');
      const periodMs = 2 * Math.PI * Math.sqrt(L * C) * 1000;
      const freqHz = 1000 / periodMs;
      const wMaxMj = 0.5 * C * Um * Um * 1000;
      const iMaxA = Um * Math.sqrt(C / L);
      const omega = 1000 / (periodMs / (2 * Math.PI));
      const uCur = Um * Math.cos(omega * t * 0.01);
      return {
        simKind,
        timeSeconds: t,
        readouts: [
          readout('T', 'Tomson davri 2π√(LC)', periodMs, 'ms', 2, true),
          readout('f', 'Kontur chastotasi', freqHz, 'Hz', 1, true),
          readout('I_m', 'Maksimal tok kuchi', iMaxA, 'A', 2),
          readout('W_max', 'Kontur to‘la energiyasi', wMaxMj, 'mJ', 2),
        ],
        graph: buildGraph(
          'LC konturda kuchlanish tebranishi u(t)',
          't (ms)',
          'u (V)',
          0,
          periodMs * 2,
          sampleCurve(0, periodMs * 2, 40, (ms) => Um * Math.cos(((2 * Math.PI) / periodMs) * ms)),
          { x: (t * 10) % (periodMs * 2), y: uCur, label: `${fmt(uCur, 1)} V` },
        ),
        statusBanner: {
          tone: 'indigo',
          text: 'Kondensator elektr maydon energiyasi (½CU²) va g‘altak magnit maydon energiyasi (½LI²) davriy almashinadi.',
        },
        scene: { indMh: p('indMh'), capUf: p('capUf'), Um, periodMs, iMaxA, phase: t },
      };
    }

    case 'snell_refraction': {
      const alpha = p('alpha');
      const n1 = Math.max(1, p('n1'));
      const n2 = Math.max(1, p('n2'));
      const sinGamma = (n1 / n2) * Math.sin((alpha * Math.PI) / 180);
      const tir = sinGamma > 1;
      const gamma = tir ? 90 : (Math.asin(Math.min(1, sinGamma)) * 180) / Math.PI;
      const critAngle = n1 > n2 ? (Math.asin(n2 / n1) * 180) / Math.PI : 90;
      return {
        simKind,
        timeSeconds: t,
        readouts: [
          readout('α', 'Tushish (= qaytish) burchagi', alpha, '°', 1),
          readout('γ', tir ? 'Sinish yo‘q (TIR)' : 'Sinish burchagi', tir ? 90 : gamma, '°', 1, true),
          readout('α_cheg', 'Chegaraviy burchak', critAngle, '°', 1, true),
          readout('v₂/c', '2-muhitda nur tezligi ulushi', 1 / n2, 'c', 2),
        ],
        graph: buildGraph(
          'Snell sinish grafigi γ(α)',
          'α (°)',
          'γ (°)',
          0,
          85,
          sampleCurve(0, 85, 34, (aDeg) => {
            const sg = (n1 / n2) * Math.sin((aDeg * Math.PI) / 180);
            return sg > 1 ? 90 : (Math.asin(sg) * 180) / Math.PI;
          }),
          { x: alpha, y: gamma, label: tir ? 'TIR!' : `γ = ${fmt(gamma, 1)}°` },
          { yMinOverride: 0, yMaxOverride: 95 },
        ),
        statusBanner: {
          tone: tir ? 'rose' : 'emerald',
          text: tir ? `To‘la ichki qaytish yuz berdi! α (${alpha}°) > α_cheg (${fmt(critAngle, 1)}°): nur ikkinchi muhitga o‘tmaydi.` : `Snell qonuni: n₁·sin(${alpha}°) = n₂·sin(${fmt(gamma, 1)}°).`,
        },
        scene: { alpha, n1, n2, gamma, tir, critAngle },
      };
    }

    case 'thin_lens_optics': {
      const rawF = p('focalCm');
      const isPlate = Math.abs(rawF) < 0.5;
      const F = isPlate ? 0 : rawF;
      const d = Math.max(4, p('objDistCm'));
      const h = p('objHeightCm');
      const optPower = isPlate ? 0 : 100 / F; // diopters
      const atFocus = !isPlate && Math.abs(d - F) < 0.5;
      const f = isPlate ? -d : atFocus ? 999 : (d * F) / (d - F);
      const mag = isPlate ? 1 : atFocus ? 99 : Math.abs(f / d);
      const imgH = Math.min(99, mag * h);
      const isReal = !isPlate && !atFocus && f > 0;
      return {
        simKind,
        timeSeconds: t,
        readouts: [
          readout('D', 'Linza optik kuchi', optPower, 'dptr', 2, true),
          readout('f', 'Tasvirgacha masofa', f, 'cm', 1, true),
          readout('Γ', 'Chiziqli kattalashtirish', mag, 'marta', 2),
          readout('H', 'Tasvir balandligi', imgH, 'cm', 1),
        ],
        graph: buildGraph(
          'Yupqa linza tasvir masofasi |f(d)|',
          'd (sm)',
          '|f| (sm)',
          6,
          60,
          sampleCurve(6, 60, 40, (dist) => {
            if (isPlate) return Math.min(120, dist);
            if (Math.abs(dist - F) < 0.5) return 120;
            return Math.min(120, Math.abs((dist * F) / (dist - F)));
          }),
          { x: d, y: Math.min(120, Math.abs(f)), label: `f = ${fmt(f, 1)} sm` },
          { yMinOverride: 0, yMaxOverride: 125 },
        ),
        statusBanner: {
          tone: isPlate ? 'indigo' : atFocus ? 'amber' : isReal ? 'emerald' : 'indigo',
          text: isPlate
            ? 'D = 0 dptr (F → ∞): yassi parallel shisha plastinka — nurlar yo‘nalishini saqlaydi (Γ = 1,00).'
            : atFocus
              ? 'd = F: nurlar linzadan parallel chiqadi, tasvir cheksizlikda!'
              : isReal
                ? `Haqiqiy, teskari tasvir (f = +${fmt(f, 1)} sm, Γ = ${fmt(mag, 2)}).`
                : `Mavhum, to‘g‘ri tasvir (f = ${fmt(f, 1)} sm, Γ = ${fmt(mag, 2)}).`,
        },
        scene: { F, d, h, f, mag, isReal, atFocus, isPlate },
      };
    }

    case 'double_slit_interference': {
      const lambdaNm = p('lambdaNm');
      const dMm = Math.max(0.05, p('slitMm'));
      const Lm = p('screenM');
      // Δy (mm) = (λ_nm * 1e-6 mm) * (L_m * 1e3 mm) / d_mm = λ_nm * L_m * 1e-3 / d_mm
      const fringeMm = (lambdaNm * Lm * 1e-3) / dMm;
      const colorHex = wavelengthNmToHex(lambdaNm);
      return {
        simKind,
        timeSeconds: t,
        readouts: [
          readout('Δy', 'Interferension yo‘l kengligi', fringeMm, 'mm', 2, true),
          readout('λ', 'To‘lqin uzunligi', lambdaNm, 'nm', 0),
          readout('y_2', '2-maksimum koordinatasi', 2 * fringeMm, 'mm', 2, true),
        ],
        graph: buildGraph(
          'Ekranda intensivlik taqsimoti I(y)/I_max',
          'y (mm)',
          'I / I_max',
          -6,
          6,
          sampleCurve(-6, 6, 60, (yMm) => {
            const arg = (Math.PI * yMm) / Math.max(fringeMm, 0.2);
            return Math.pow(Math.cos(arg), 2);
          }),
          { x: fringeMm, y: 1, label: `Δy = ${fmt(fringeMm, 2)} mm` },
          { yMinOverride: 0, yMaxOverride: 1.1 },
        ),
        statusBanner: {
          tone: 'indigo',
          text: `Yung tajribasi: yo‘llar farqi Δr = kλ bo‘lgan nuqtalarda yorug‘lik maksimumlari hosil bo‘ladi.`,
        },
        scene: { lambdaNm, dMm, Lm, fringeMm, colorHex },
      };
    }

    case 'polarization_malus': {
      const theta = p('theta');
      const I0 = p('I0');
      const cos2 = Math.pow(Math.cos((theta * Math.PI) / 180), 2);
      const I = I0 * cos2;
      return {
        simKind,
        timeSeconds: t,
        readouts: [
          readout('I', 'O‘tgan nur intensivligi', I, 'W/m²', 2, true),
          readout('cos²θ', 'O‘tkazish koeffitsiyenti', cos2 * 100, '%', 1, true),
          readout('θ', 'Analizator burchagi', theta, '°', 0),
        ],
        graph: buildGraph(
          'Malyus qonuni: I(θ) = I₀·cos²θ',
          'θ (°)',
          'I (W/m²)',
          0,
          180,
          sampleCurve(0, 180, 36, (deg) => I0 * Math.pow(Math.cos((deg * Math.PI) / 180), 2)),
          { x: theta, y: I, label: `I = ${fmt(I, 1)} W/m²` },
          { yMinOverride: 0 },
        ),
        statusBanner: {
          tone: theta === 90 ? 'rose' : 'emerald',
          text: theta === 90 ? 'θ = 90°: qutblagich va analizator o‘qlari perpendikulyar — yorug‘lik to‘liq to‘sildi (I = 0)!' : 'Yorug‘likning qutblanishi elektromagnit to‘lqinlarning ko‘ndalang to‘lqin ekanini isbotlaydi.',
        },
        scene: { theta, I0, I, cos2 },
      };
    }

    case 'relativistic_kinematics': {
      const beta = Math.min(0.99, Math.max(0, p('beta')));
      const dt0 = p('dt0');
      const l0 = p('l0');
      const gamma = 1 / Math.sqrt(1 - beta * beta);
      const dt = gamma * dt0;
      const l = l0 / gamma;
      return {
        simKind,
        timeSeconds: t,
        readouts: [
          readout('γ', 'Lorens faktori', gamma, '', 3, true),
          readout('Δt', 'Kuzatuvchi o‘lchagan vaqt', dt, 's', 2, true),
          readout('l', 'Qisqargan uzunlik', l, 'm', 2, true),
          readout('v', 'Tezlik', beta * 3e5, 'km/s', 0),
        ],
        graph: buildGraph(
          'Lorens faktori γ(v/c) = 1 / √(1 − β²)',
          'β = v/c',
          'γ',
          0,
          0.98,
          sampleCurve(0, 0.98, 40, (b) => 1 / Math.sqrt(1 - b * b)),
          { x: beta, y: gamma, label: `γ = ${fmt(gamma, 2)}` },
          { yMinOverride: 1 },
        ),
        statusBanner: {
          tone: beta >= 0.5 ? 'indigo' : 'emerald',
          text: beta < 0.1 ? 'v ≪ c: klassik Nyuton mexanikasi juda yuqori aniqlikda ishlaydi (γ ≈ 1).' : `Relyativistik effekt yaqqol: vaqt ${fmt(gamma, 2)} marta sekinlashdi, bo‘ylama uzunlik ${fmt(gamma, 2)} marta qisqardi.`,
        },
        scene: { beta, gamma, dt0, dt, l0, l, phase: t },
      };
    }

    case 'relativistic_energy': {
      const beta = Math.min(0.99, Math.max(0, p('beta')));
      const E0 = p('E0');
      const gamma = 1 / Math.sqrt(1 - beta * beta);
      const E = gamma * E0;
      const Ek = (gamma - 1) * E0;
      const EkClass = 0.5 * E0 * beta * beta;
      const pc = gamma * beta * E0;
      return {
        simKind,
        timeSeconds: t,
        readouts: [
          readout('E', 'To‘la energiya (γmc²)', E, 'MeV', 2, true),
          readout('E_k', 'Relyativistik kinetik energiya', Ek, 'MeV', 2, true),
          readout('E_k,kl', 'Klassik ½mv² taqribiylik', EkClass, 'MeV', 2),
          readout('p·c', 'Relyativistik impuls (pc)', pc, 'MeV', 2),
        ],
        graph: buildGraph(
          'Relyativistik va klassik E_k(v/c) solishtiruvi',
          'β = v/c',
          'E_k (MeV)',
          0,
          0.98,
          sampleCurve(0, 0.98, 40, (b) => (1 / Math.sqrt(1 - b * b) - 1) * E0),
          { x: Math.min(beta, 0.98), y: Ek, label: `E_k = ${fmt(Ek, 2)} MeV` },
          {
            yMinOverride: 0,
            secondaryPoints: sampleCurve(0, 0.98, 40, (b) => 0.5 * E0 * b * b),
            secondaryLabel: 'Klassik ½mv²',
          },
        ),
        statusBanner: {
          tone: 'indigo',
          text: 'Massali jism v → c ga yaqinlashganda E_k → ∞ ga intiladi — shuning uchun c tezlik chegarasidir.',
        },
        scene: { beta, gamma, E0, E, Ek, EkClass, pc },
      };
    }

    case 'photoelectric_effect': {
      const lambda = p('lambda');
      const workFn = p('workFn');
      const intensity = p('intensity');
      const ePhoton = 1240 / lambda;
      const redLimitNm = 1240 / workFn;
      const emitted = ePhoton > workFn;
      const ekMax = emitted ? ePhoton - workFn : 0;
      const stopVolt = ekMax;
      const photocurrentMa = emitted ? (intensity / 100) * 4.5 : 0;
      return {
        simKind,
        timeSeconds: t,
        readouts: [
          readout('E_γ', 'Foton energiyasi (hc/λ)', ePhoton, 'eV', 2, true),
          readout('λ_qizil', 'Qizil chegara', redLimitNm, 'nm', 0),
          readout('E_k,max', 'Fotoelektron maks. E_k', ekMax, 'eV', 2, true),
          readout('U_t', 'Tormozlovchi kuchlanish', stopVolt, 'V', 2),
          readout('I_to‘y', 'To‘yinish fototoki', photocurrentMa, 'mA', 2),
        ],
        graph: buildGraph(
          'Eynshteyn qonuni: E_k,max(λ)',
          'λ (nm)',
          'E_k,max (eV)',
          200,
          700,
          sampleCurve(200, 700, 35, (nm) => Math.max(0, 1240 / nm - workFn)),
          { x: lambda, y: ekMax, label: emitted ? `${fmt(ekMax, 2)} eV` : '0 eV' },
          { yMinOverride: 0 },
        ),
        statusBanner: {
          tone: emitted ? 'emerald' : 'rose',
          text: emitted ? `E_γ (${fmt(ePhoton, 2)} eV) > A_chiq (${fmt(workFn, 1)} eV): fotoelektronlar uchib chiqmoqda!` : `Fotoeffekt YO‘Q: λ > λ_qizil (${fmt(redLimitNm, 0)} nm). Intensivlik qancha oshirilmasin elektron chiqmaydi!`,
        },
        scene: { lambda, workFn, intensity, emitted, ekMax, colorHex: wavelengthNmToHex(lambda), phase: t },
      };
    }

    case 'bohr_atom_levels': {
      const nLow = Math.min(5, Math.max(1, Math.round(p('nLow'))));
      const nHigh = Math.max(nLow + 1, Math.min(6, Math.round(p('nHigh'))));
      const absorption = Math.round(p('mode')) === 1;
      const eLow = -13.6 / (nLow * nLow);
      const eHigh = -13.6 / (nHigh * nHigh);
      const dE = eHigh - eLow;
      const lambdaNm = 1240 / dE;
      const series = nLow === 1 ? 'Layman (ultrabinafsha)' : nLow === 2 ? 'Balmer (ko‘rinadigan)' : 'Pashen (infraqizil)';
      return {
        simKind,
        timeSeconds: t,
        readouts: [
          readout('ΔE', 'Kvant o‘tish energiyasi', dE, 'eV', 2, true),
          readout('λ', 'Foton to‘lqin uzunligi', lambdaNm, 'nm', 1, true),
          readout('E_n1', `${nLow}-sath energiyasi`, eLow, 'eV', 2),
          readout('E_n2', `${nHigh}-sath energiyasi`, eHigh, 'eV', 2),
        ],
        graph: buildGraph(
          'Vodorod atomi energetik sathlari E_n = −13.6 / n²',
          'n',
          'E_n (eV)',
          1,
          8,
          [1, 2, 3, 4, 5, 6, 7, 8].map((n) => ({ x: n, y: -13.6 / (n * n) })),
          { x: nHigh, y: eHigh, label: `n=${nHigh} (${fmt(eHigh, 2)} eV)` },
          { yMinOverride: -14.2, yMaxOverride: 0 },
        ),
        statusBanner: {
          tone: 'indigo',
          text: `${series} seriyasi: elektron n=${absorption ? nLow : nHigh} → n=${absorption ? nHigh : nLow} ga o‘tganda ${fmt(dE, 2)} eV foton ${absorption ? 'yutiladi' : 'nurlanadi'}.`,
        },
        scene: { nLow, nHigh, absorption, dE, lambdaNm, colorHex: wavelengthNmToHex(lambdaNm), phase: t },
      };
    }

    case 'radioactive_decay': {
      const N0 = p('N0');
      const T12 = Math.max(0.5, p('halfLife'));
      const timeH = p('timeH');
      const remaining = N0 * Math.pow(2, -timeH / T12);
      const decayed = N0 - remaining;
      const pct = Math.pow(2, -timeH / T12) * 100;
      return {
        simKind,
        timeSeconds: t,
        readouts: [
          readout('N(t)', 'Qolgan aktiv yadrolar', remaining, 'ta', 1, true),
          readout('ΔN', 'Yemirilgan yadrolar', decayed, 'ta', 1, true),
          readout('N/N_0', 'Qolgan ulush', pct, '%', 1),
          readout('t/T_½', 'Yarim davrlar soni', timeH / T12, 'ta', 2),
        ],
        graph: buildGraph(
          'Radioaktiv yemirilish qonuni N(t) = N₀ · 2^(−t/T_½)',
          't (soat)',
          'N(t)',
          0,
          60,
          sampleCurve(0, 60, 40, (hr) => N0 * Math.pow(2, -hr / T12)),
          { x: timeH, y: remaining, label: `N = ${fmt(remaining, 0)}` },
          { yMinOverride: 0, yMaxOverride: N0 * 1.05 },
        ),
        statusBanner: {
          tone: 'amber',
          text: `${fmt(timeH / T12, 1)} ta yarim yemirilish davri o‘tdi: dastlabki yadrolarning ${fmt(pct, 1)}% qismi saqlanib qoldi.`,
        },
        scene: { N0, T12, timeH, remaining, decayed, pct },
      };
    }

    case 'math_trig_toolkit': {
      const c = Math.max(1, p('hypotenuse'));
      const alpha = Math.min(85, Math.max(5, p('alpha')));
      const expN = Math.round(p('expN'));
      const rad = (alpha * Math.PI) / 180;
      const oppA = c * Math.sin(rad);
      const adjB = c * Math.cos(rad);
      const tanAlpha = Math.tan(rad);
      const pythCheck = Math.sqrt(oppA * oppA + adjB * adjB);
      const sciValue = c * Math.pow(10, expN);
      return {
        simKind,
        timeSeconds: t,
        readouts: [
          readout('a', 'Qarshi katet (c·sinα)', oppA, 'N', 2, true),
          readout('b', 'Yopishgan katet (c·cosα)', adjB, 'N', 2, true),
          readout('tg α', 'Nisbat a / b', tanAlpha, '', 3),
          readout('√(a²+b²)', 'Pifagor tekshiruvi', pythCheck, 'N', 2),
          readout('c·10ⁿ', 'Ilmiy daraja qiymati', sciValue, 'N', 2),
        ],
        graph: buildGraph(
          'Trigonometrik proyeksiyalar: a(α)=c·sinα va b(α)=c·cosα',
          'α (°)',
          'Kuch (N)',
          0,
          90,
          sampleCurve(0, 90, 36, (deg) => c * Math.sin((deg * Math.PI) / 180)),
          { x: alpha, y: oppA, label: `c·sin(${alpha}°) = ${fmt(oppA, 2)} N` },
          {
            yMinOverride: 0,
            yMaxOverride: c * 1.08,
            secondaryPoints: sampleCurve(0, 90, 36, (deg) => c * Math.cos((deg * Math.PI) / 180)),
            secondaryLabel: 'c·cosα',
          },
        ),
        statusBanner: {
          tone: alpha === 30 || alpha === 45 || alpha === 60 ? 'emerald' : 'indigo',
          text: `Pifagor ayniyati: a² + b² = ${fmt(oppA, 2)}² + ${fmt(adjB, 2)}² = ${fmt(c * c, 1)} = c²; sin²α + cos²α = 1.`,
        },
        scene: { c, alpha, expN, oppA, adjB, tanAlpha },
      };
    }

    case 'rotational_statics': {
      const m1 = Math.max(0.5, p('m1'));
      const d1 = Math.max(0.1, p('d1'));
      const d2 = Math.max(0.1, p('d2'));
      const m2 = 4; // Reference 4 kg load on right arm
      const g = 10;
      const F1 = m1 * g;
      const F2 = m2 * g;
      const M1 = F1 * d1;
      const M2 = F2 * d2;
      const netM = M1 - M2;
      const d2Eq = M1 / F2;
      const reactionN = F1 + F2;
      const balanced = Math.abs(netM) < 0.25;
      const tiltDeg = Math.max(-18, Math.min(18, -netM * 0.45));
      return {
        simKind,
        timeSeconds: t,
        readouts: [
          readout('M_1', 'Chap kuch momenti (F₁d₁)', M1, 'N·m', 1, true),
          readout('M_2', 'O‘ng kuch momenti (F₂d₂)', M2, 'N·m', 1, true),
          readout('ΔM', 'Natijaviy moment (M₁−M₂)', netM, 'N·m', 1),
          readout('d_2,muv', 'Muvozanat yelkasi', d2Eq, 'm', 2, true),
          readout('N_tay', 'Tayanch reaksiyasi', reactionN, 'N', 0),
        ],
        graph: buildGraph(
          'Momentlar muvozanati: M₂(d₂) va M₁ chizig‘i kesishuvi',
          'd₂ (m)',
          'M (N·m)',
          0.2,
          2.4,
          sampleCurve(0.2, 2.4, 24, (arm) => F2 * arm),
          { x: d2, y: M2, label: balanced ? `Muvozanat! (${fmt(M2, 1)} N·m)` : `M₂ = ${fmt(M2, 1)} N·m` },
          {
            yMinOverride: 0,
            secondaryPoints: sampleCurve(0.2, 2.4, 12, () => M1),
            secondaryLabel: 'M₁ = F₁d₁',
          },
        ),
        statusBanner: {
          tone: balanced ? 'emerald' : 'amber',
          text: balanced
            ? `Statik muvozanat qaror topdi! M₁ = M₂ = ${fmt(M1, 1)} N·m va ∑F = 0 (N = ${fmt(reactionN, 0)} N).`
            : `Muvozanat uchun o‘ng yelkani d₂ = ${fmt(d2Eq, 2)} m ga keltiring (hozirda ΔM = ${fmt(netM, 1)} N·m).`,
        },
        scene: { m1, m2, d1, d2, M1, M2, netM, tiltDeg, balanced, reactionN },
      };
    }

    case 'universal_gravitation': {
      const hKm = Math.max(0, p('altKm'));
      const mSat = Math.max(10, p('satMassKg'));
      const massRatio = Math.max(0.25, p('planetMassRatio'));
      const rPlanetKm = 6400;
      const rKm = rPlanetKm + hKm;
      const g0 = 10 * massRatio;
      const gH = g0 * Math.pow(rPlanetKm / rKm, 2);
      const fgN = mSat * gH;
      const rMeters = rKm * 1000;
      const vOrbKms = Math.sqrt(gH * rMeters) / 1000;
      const vEscKms = Math.SQRT2 * vOrbKms;
      const periodMin = (2 * Math.PI * rMeters) / (vOrbKms * 1000 * 60);
      const angleRad = (t * 0.9) % (2 * Math.PI);
      return {
        simKind,
        timeSeconds: t,
        readouts: [
          readout('g(h)', 'Gravitatsion tezlanish', gH, 'm/s²', 2, true),
          readout('v_orb', 'Aylana orbita tezligi', vOrbKms, 'km/s', 2, true),
          readout('v_2(h)', 'Uchib ketish tezligi', vEscKms, 'km/s', 2),
          readout('T', 'Orbital aylanish davri', periodMin, 'min', 1, true),
          readout('F_g', 'Tortishish kuchi', fgN, 'N', 0),
        ],
        graph: buildGraph(
          'Balandlik bo‘yicha g(h) = g₀ · (R / (R + h))² kamayishi',
          'h (km)',
          'g (m/s²)',
          0,
          12800,
          sampleCurve(0, 12800, 32, (alt) => g0 * Math.pow(rPlanetKm / (rPlanetKm + alt), 2)),
          { x: hKm, y: gH, label: `g = ${fmt(gH, 2)} m/s²` },
          { yMinOverride: 0 },
        ),
        statusBanner: {
          tone: hKm === 0 ? 'emerald' : 'indigo',
          text:
            hKm === 0
              ? `h = 0 km: sirt yaqinidagi birinchi kosmik tezlik v₁ = √(g₀R) = ${fmt(vOrbKms, 2)} km/s!`
              : `r = R + h = ${fmt(rKm, 0)} km: balandlik ortsa g(h) ~ 1/r² va orbital tezlik v ~ 1/√r kamayadi, davr T esa ortadi (Kepler III qonuni).`,
        },
        scene: { hKm, rKm, rPlanetKm, gH, vOrbKms, periodMin, angleRad, massRatio },
      };
    }

    case 'humidity_surface_tension': {
      const sigmaMn = Math.max(10, p('sigmaMn'));
      const rMm = Math.max(0.1, p('radiusMm'));
      const phi = Math.min(100, Math.max(0, p('humidityPct')));
      const sigma = sigmaMn * 1e-3; // N/m
      const rM = rMm * 1e-3; // m
      const rho = 1000;
      const g = 10;
      const hMm = ((2 * sigma) / (rho * g * rM)) * 1000;
      const laplacePa = (2 * sigma) / rM;
      const fSurfaceUn = 2 * Math.PI * rM * sigma * 1e6; // microNewtons
      const pSatKpa = 2.33; // Saturated water vapor at 20°C
      const pVaporKpa = (phi / 100) * pSatKpa;
      return {
        simKind,
        timeSeconds: t,
        readouts: [
          readout('h', 'Kapillyar ko‘tarilish', hMm, 'mm', 2, true),
          readout('Δp', 'Laplas bosimi (2σ/r)', laplacePa, 'Pa', 1, true),
          readout('F_st', 'Menisk sirt taranglik kuchi', fSurfaceUn, 'μN', 1),
          readout('p_bug‘', 'Bug‘ parsial bosimi (20°C)', pVaporKpa, 'kPa', 2, true),
        ],
        graph: buildGraph(
          'Jurin qonuni: kapillyar balandlik h(r) = 2σ / (ρgr)',
          'r (mm)',
          'h (mm)',
          0.2,
          2.0,
          sampleCurve(0.2, 2.0, 36, (radMm) => ((2 * sigma) / (rho * g * (radMm * 1e-3))) * 1000),
          { x: rMm, y: hMm, label: `h = ${fmt(hMm, 1)} mm` },
          { yMinOverride: 0 },
        ),
        statusBanner: {
          tone: phi >= 100 ? 'amber' : phi >= 40 && phi <= 65 ? 'emerald' : 'indigo',
          text:
            phi >= 100
              ? 'φ = 100% (shudring nuqtasi!): bug‘ to‘yingan holatga yetdi — kondensatsiya boshlanadi.'
              : `Kapillyar naycha radiusi kichraysa h ~ 1/r ortadi; inson uchun qulay nisbiy namlik 40–60% (hozirda φ = ${phi}%).`,
        },
        scene: { sigmaMn, rMm, phi, hMm, laplacePa, pVaporKpa },
      };
    }

    case 'solids_elasticity_young': {
      const fKn = Math.max(0.5, p('forceKn'));
      const sMm2 = Math.max(5, p('areaMm2'));
      const eGpa = Math.max(20, p('youngGpa'));
      const l0M = 2.0; // 2.0 m reference specimen rod
      const forceN = fKn * 1e3;
      const areaM2 = sMm2 * 1e-6;
      const youngPa = eGpa * 1e9;
      const stressMpa = forceN / areaM2 / 1e6;
      const strain = (stressMpa * 1e6) / youngPa;
      const strainPct = strain * 100;
      const deltaLMm = strain * l0M * 1000;
      const epJ = 0.5 * forceN * (strain * l0M);
      const highStress = stressMpa > 500;
      return {
        simKind,
        timeSeconds: t,
        readouts: [
          readout('σ', 'Mexanik kuchlanish (F/S)', stressMpa, 'MPa', 1, true),
          readout('Δl', 'Absolyut uzayish (l₀=2m)', deltaLMm, 'mm', 2, true),
          readout('ε', 'Nisbiy uzayish (σ/E)', strainPct, '%', 3),
          readout('E_p', 'Elastik deformatsiya energiyasi', epJ, 'J', 2),
        ],
        graph: buildGraph(
          'Guk qonuni kuchlanish diagrammasi σ(F) = F / S',
          'F (kN)',
          'σ (MPa)',
          0,
          40,
          sampleCurve(0, 40, 25, (kn) => (kn * 1e3) / areaM2 / 1e6),
          { x: fKn, y: stressMpa, label: `σ = ${fmt(stressMpa, 0)} MPa` },
          { yMinOverride: 0 },
        ),
        statusBanner: {
          tone: highStress ? 'rose' : 'emerald',
          text: highStress
            ? `Diqqat: σ = ${fmt(stressMpa, 0)} MPa > 500 MPa — proporsionallik chegarasidan o‘tib plastik oqish xavfi yuzaga keladi!`
            : `Elastik deformatsiya sohasi: σ = E·ε (${fmt(stressMpa, 1)} MPa), sterjen bikirligi k = ES/l₀ = ${fmt((youngPa * areaM2) / l0M / 1e6, 2)} MN/m.`,
        },
        scene: { fKn, sMm2, eGpa, stressMpa, deltaLMm, highStress },
      };
    }

    case 'kirchhoff_networks': {
      const E1 = p('E1');
      const E2 = p('E2');
      const R3 = Math.max(1, p('R3'));
      const R1 = 4;
      const R2 = 6;
      // Exact nodal/Kirchhoff solution for 2-loop circuit with shared central branch R3:
      // (E1 - U_AB)/R1 + (E2 - U_AB)/R2 = U_AB / R3
      const gSum = 1 / R1 + 1 / R2 + 1 / R3;
      const uAb = (E1 / R1 + E2 / R2) / gSum;
      const I1 = (E1 - uAb) / R1;
      const I2 = (E2 - uAb) / R2;
      const I3 = uAb / R3;
      const kclCheck = I1 + I2 - I3;
      return {
        simKind,
        timeSeconds: t,
        readouts: [
          readout('I_1', '1-shoxobcha toki', I1, 'A', 2, true),
          readout('I_2', '2-shoxobcha toki', I2, 'A', 2, true),
          readout('I_3', 'Tugun yig‘indi toki (I₁+I₂)', I3, 'A', 2, true),
          readout('U_AB', 'A-B tugunlar kuchlanishi', uAb, 'V', 2),
          readout('∑I_A', 'Kirxgof 1-qoida balansi', Math.abs(kclCheck) < 1e-9 ? 0 : kclCheck, 'A', 3),
        ],
        graph: buildGraph(
          'Markaziy tarmoq toki I₃(R₃) va 2-tarmoq toki I₂(R₃)',
          'R₃ (Ω)',
          'I (A)',
          2,
          20,
          sampleCurve(2, 20, 30, (r3) => {
            const u = (E1 / R1 + E2 / R2) / (1 / R1 + 1 / R2 + 1 / r3);
            return u / r3;
          }),
          { x: R3, y: I3, label: `I₃ = ${fmt(I3, 2)} A` },
          {
            secondaryPoints: sampleCurve(2, 20, 30, (r3) => {
              const u = (E1 / R1 + E2 / R2) / (1 / R1 + 1 / R2 + 1 / r3);
              return (E2 - u) / R2;
            }),
            secondaryLabel: 'I₂ (A)',
          },
        ),
        statusBanner: {
          tone: I2 < 0 ? 'amber' : 'emerald',
          text:
            I2 < 0
              ? `I₂ = ${fmt(I2, 2)} A < 0: 1-manba ustun kelib (U_AB > ℰ₂), 2-manba orqali teskari (zaryadlash) toki o‘tmoqda! I₁ + I₂ = ${fmt(I3, 2)} A.`
              : `Kirxgof 1- va 2-qoidalari bajarildi: A tugunda I₁ (${fmt(I1, 2)} A) + I₂ (${fmt(I2, 2)} A) = I₃ (${fmt(I3, 2)} A).`,
        },
        scene: { E1, E2, R1, R2, R3, I1, I2, I3, uAb },
      };
    }

    case 'current_in_media_electrolysis': {
      const I = Math.max(0.1, p('currentA'));
      const tMin = Math.max(1, p('timeMin'));
      const kMgC = Math.max(0.05, p('kMgPerC'));
      const tSec = tMin * 60;
      const chargeC = I * tSec;
      const massG = kMgC * 1e-3 * chargeC;
      const faradayEqMol = chargeC / 96500;
      return {
        simKind,
        timeSeconds: t,
        readouts: [
          readout('m', 'Katodda ajralgan modda', massG, 'g', 3, true),
          readout('q', 'O‘tgan elektr zaryadi (I·t)', chargeC, 'C', 0, true),
          readout('k', 'Elektrokimyoviy ekvivalent', kMgC, 'mg/C', 2),
          readout('q/F', 'Ekvivalent mol ulushi', faradayEqMol, 'mol', 3),
        ],
        graph: buildGraph(
          'Faradey 1-qonuni: ajralgan massa m(t) = k · I · t',
          't (min)',
          'm (g)',
          0,
          60,
          sampleCurve(0, 60, 30, (mins) => kMgC * 1e-3 * I * (mins * 60)),
          { x: tMin, y: massG, label: `m = ${fmt(massG, 2)} g` },
          { yMinOverride: 0 },
        ),
        statusBanner: {
          tone: 'emerald',
          text: `Elektrolitda musbat kationlar katodga (−), manfiy anionlar anodga (+) harakatlanib m = kIt = ${fmt(massG, 3)} g sof modda ajraldi.`,
        },
        scene: { I, tMin, kMgC, massG, chargeC, phase: t },
      };
    }

    case 'ac_transformer_lab': {
      const f = Math.max(10, p('freqHz'));
      const lMh = Math.max(5, p('indMh'));
      const ratio = Math.max(0.1, p('turnsRatio')); // N2 / N1
      const U1 = 100; // 100 V primary RMS
      const R = 30; // 30 Ohm active load
      const cUf = 100; // 100 uF series capacitor
      const U2 = U1 * ratio;
      const omega = 2 * Math.PI * f;
      const xL = omega * (lMh * 1e-3);
      const xC = 1 / (omega * (cUf * 1e-6));
      const Z = Math.sqrt(R * R + Math.pow(xL - xC, 2));
      const I2 = U2 / Z;
      const cosPhi = R / Z;
      const activePowerW = I2 * I2 * R;
      const fRes = 1 / (2 * Math.PI * Math.sqrt(lMh * 1e-3 * cUf * 1e-6));
      const inRes = Math.abs(f - fRes) <= 3;
      return {
        simKind,
        timeSeconds: t,
        readouts: [
          readout('U_2', '2-chulg‘am kuchlanishi', U2, 'V', 1, true),
          readout('Z', 'To‘la impedans √(R²+(X_L−X_C)²)', Z, 'Ω', 2, true),
          readout('I_2', 'Effektiv tok (U₂/Z)', I2, 'A', 2, true),
          readout('cos φ', 'Quvvat koeffitsiyenti (R/Z)', cosPhi, '', 2),
          readout('P', 'Faol quvvat (I₂²R)', activePowerW, 'W', 1),
        ],
        graph: buildGraph(
          'O‘zgaruvchan tok rezonans egri chizig‘i I₂(f)',
          'f (Hz)',
          'I₂ (A)',
          20,
          150,
          sampleCurve(20, 150, 52, (hz) => {
            const w = 2 * Math.PI * hz;
            const xl = w * (lMh * 1e-3);
            const xc = 1 / (w * (cUf * 1e-6));
            return U2 / Math.sqrt(R * R + Math.pow(xl - xc, 2));
          }),
          { x: f, y: I2, label: `I₂ = ${fmt(I2, 2)} A` },
          { yMinOverride: 0 },
        ),
        statusBanner: {
          tone: inRes ? 'emerald' : 'indigo',
          text: inRes
            ? `Kuchlanishlar rezonansi (X_L ≈ X_C, f₀ ≈ ${fmt(fRes, 1)} Hz): Z_min = R = 30 Ω, cos φ ≈ 1 va tok maksimal!`
            : `${ratio > 1 ? 'Kuchaytiruvchi' : ratio < 1 ? 'Pasaytiruvchi' : '1:1'} transformator (U₁=100V → U₂=${fmt(U2, 0)}V): X_L=${fmt(xL, 1)} Ω, X_C=${fmt(xC, 1)} Ω.`,
        },
        scene: { f, lMh, ratio, U1, U2, xL, xC, Z, I2, cosPhi, fRes, phase: t },
      };
    }

    case 'spherical_mirror_lab': {
      const rawR = p('radiusCm');
      const isPlane = Math.abs(rawR) < 1;
      const F = isPlane ? 0 : rawR / 2;
      const d = Math.max(4, p('objDistCm'));
      const h = p('objHeightCm');
      const atFocus = !isPlane && Math.abs(d - F) < 0.5;
      const f = isPlane ? -d : atFocus ? 999 : (d * F) / (d - F);
      const mag = isPlane ? 1 : atFocus ? 99 : Math.abs(f / d);
      const imgH = Math.min(99, mag * h);
      const isReal = !isPlane && !atFocus && f > 0;
      return {
        simKind,
        timeSeconds: t,
        readouts: [
          readout('F', 'Ko‘zgu fokusi (R/2)', F, 'cm', 1, true),
          readout('f', 'Tasvir masofasi', f, 'cm', 1, true),
          readout('Γ', 'Kattalashtirish |f|/d', mag, 'marta', 2),
          readout('H', 'Tasvir balandligi', imgH, 'cm', 1),
        ],
        graph: buildGraph(
          'Sferik ko‘zgu tasvir masofasi |f(d)|',
          'd (sm)',
          '|f| (sm)',
          6,
          60,
          sampleCurve(6, 60, 40, (dist) => {
            if (isPlane) return Math.min(120, dist);
            if (Math.abs(dist - F) < 0.5) return 120;
            return Math.min(120, Math.abs((dist * F) / (dist - F)));
          }),
          { x: d, y: Math.min(120, Math.abs(f)), label: `f = ${fmt(f, 1)} sm` },
          { yMinOverride: 0, yMaxOverride: 125 },
        ),
        statusBanner: {
          tone: isPlane ? 'indigo' : atFocus ? 'amber' : isReal ? 'emerald' : 'indigo',
          text: isPlane
            ? 'Yassi ko‘zgu (R → ∞): ko‘zgu ortida buyumga simmetrik va o‘ziga teng mavhum to‘g‘ri tasvir (f = −d, Γ = 1).'
            : atFocus
              ? 'd = F = R/2: botiq ko‘zgudan qaytgan nurlar parallel dasta bo‘lib ketadi (projektor rejimi)!'
              : isReal
                ? `Botiq ko‘zgu haqiqiy, teskari tasvir berdi (ko‘zgu oldida f = +${fmt(f, 1)} sm, Γ = ${fmt(mag, 2)}).`
                : `Ko‘zgu ortida mavhum, to‘g‘ri tasvir hosil bo‘ldi (f = ${fmt(f, 1)} sm, Γ = ${fmt(mag, 2)}).`,
        },
        scene: { R: rawR, F, d, h, f, mag, isReal, atFocus, isPlane },
      };
    }

    case 'nuclear_fission_fusion': {
      const rodPct = Math.min(100, Math.max(0, p('rodPct')));
      const massG = Math.max(0.1, p('fuelMassG'));
      const gen = Math.max(1, Math.round(p('generations')));
      // k = 1.30 at 0% rods -> 1.00 stationary at 50% rods -> 0.70 subcritical at 100% rods
      const kFactor = Number((1.3 - 0.6 * (rodPct / 100)).toFixed(3));
      const N0 = 100;
      const nGen = N0 * Math.pow(kFactor, gen);
      // 1 fission of U-235 releases 200 MeV = 3.2e-11 J; N_A = 6e23 /mol, M = 235 g/mol
      const energyGj = (massG / 235) * 6e23 * 3.2e-11 * 1e-9;
      const coalTons = energyGj / 30;
      return {
        simKind,
        timeSeconds: t,
        readouts: [
          readout('k', 'Neytron ko‘payish koeff.', kFactor, '', 2, true),
          readout('N_n', `${gen}-avlod neytronlari`, nGen, 'ta', 0, true),
          readout('E_to‘l', 'Uran bo‘linish energiyasi', energyGj, 'GJ', 1, true),
          readout('m_ko‘m', 'Ko‘mir ekvivalenti', coalTons, 't', 1),
        ],
        graph: buildGraph(
          'Zanjir reaksiyasida neytronlar soni N(n) = N₀ · kⁿ',
          'Avlod n',
          'N(n)',
          0,
          10,
          sampleCurve(0, 10, 20, (gIdx) => N0 * Math.pow(kFactor, gIdx)),
          { x: gen, y: nGen, label: `k=${fmt(kFactor, 2)} → N=${fmt(nGen, 0)}` },
          { yMinOverride: 0 },
        ),
        statusBanner: {
          tone: Math.abs(kFactor - 1) < 0.015 ? 'emerald' : kFactor > 1 ? 'rose' : 'amber',
          text:
            Math.abs(kFactor - 1) < 0.015
              ? 'k = 1,00 (Statsionar rejim): yadro reaktori barqaror va xavfsiz quvvat ishlab chiqarmoqda!'
              : kFactor > 1
                ? `k = ${fmt(kFactor, 2)} > 1 (Superkritik ko‘chkisimon o‘sish!): quvvatni jilovlash uchun bor-kadmiy sterjenlarini pastga tushiring!`
                : `k = ${fmt(kFactor, 2)} < 1 (Subkritik so‘nish): sterjenlar neytronlarni yutib zanjir reaksiyasini to‘xtatmoqda.`,
        },
        scene: { rodPct, massG, gen, kFactor, nGen, energyGj, phase: t },
      };
    }
  }
}
