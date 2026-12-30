import 'dart:async';
import 'dart:math' as math;

import 'package:flutter/material.dart';

import '../../core/constants/app_colors.dart';
import '../../core/l10n/app_strings.dart';
import '../../core/theme/app_semantic_colors.dart';
import '../../core/theme/app_typography.dart';
import '../../core/widgets/app_button.dart';
import '../../core/widgets/math_text.dart';
import '../../domain/entities/lesson.dart';

class PhysicsSliderSpecDart {
  final String id;
  final String symbol;
  final String label;
  final String unit;
  final double min;
  final double max;
  final double step;
  final double defaultValue;

  const PhysicsSliderSpecDart({
    required this.id,
    required this.symbol,
    required this.label,
    required this.unit,
    required this.min,
    required this.max,
    required this.step,
    required this.defaultValue,
  });

  int get divisions =>
      math.max(1, ((max - min) / (step <= 0 ? 1 : step)).round());
}

class PhysicsReadoutDart {
  final String symbol;
  final String label;
  final String value;
  final double rawValue;
  final String unit;
  final bool highlight;

  const PhysicsReadoutDart({
    required this.symbol,
    required this.label,
    required this.value,
    required this.rawValue,
    required this.unit,
    this.highlight = false,
  });
}

class PhysicsGraphModelDart {
  final String title;
  final String xLabel;
  final String yLabel;
  final double xMin;
  final double xMax;
  final double yMin;
  final double yMax;
  final List<Offset> points;
  final List<Offset>? secondaryPoints;
  final String? secondaryLabel;
  final Offset activePoint;
  final String activeLabel;

  const PhysicsGraphModelDart({
    required this.title,
    required this.xLabel,
    required this.yLabel,
    required this.xMin,
    required this.xMax,
    required this.yMin,
    required this.yMax,
    required this.points,
    required this.activePoint,
    required this.activeLabel,
    this.secondaryPoints,
    this.secondaryLabel,
  });
}

class PhysicsSimulationOutputDart {
  final String simKind;
  final double timeSeconds;
  final List<PhysicsReadoutDart> readouts;
  final PhysicsGraphModelDart graph;
  final String statusText;
  final Map<String, double> scene;

  const PhysicsSimulationOutputDart({
    required this.simKind,
    required this.timeSeconds,
    required this.readouts,
    required this.graph,
    required this.statusText,
    this.scene = const {},
  });
}

const List<String> allPhysicsSimKindsDart = [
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

const Map<String, List<PhysicsSliderSpecDart>> _sliderCatalog = {
  'measurement_si': [
    PhysicsSliderSpecDart(id: 'lengthCm', symbol: 'L', label: 'Uzunlik (sm)', unit: 'sm', min: 10, max: 250, step: 5, defaultValue: 120),
    PhysicsSliderSpecDart(id: 'timeMin', symbol: 't', label: 'Vaqt (daqiqa)', unit: 'min', min: 0.5, max: 10, step: 0.5, defaultValue: 2),
    PhysicsSliderSpecDart(id: 'massG', symbol: 'm', label: 'Massa (gramm)', unit: 'g', min: 100, max: 5000, step: 100, defaultValue: 1500),
  ],
  'measurement_error': [
    PhysicsSliderSpecDart(id: 'trueLengthMm', symbol: 'L₀', label: 'Buyum uzunligi', unit: 'mm', min: 20, max: 120, step: 2, defaultValue: 50),
    PhysicsSliderSpecDart(id: 'scaleStepMm', symbol: 'c', label: 'Bölinma qiymati', unit: 'mm', min: 0.5, max: 5, step: 0.5, defaultValue: 1),
    PhysicsSliderSpecDart(id: 'trials', symbol: 'N', label: 'Ölçaşlar soni', unit: 'marta', min: 3, max: 10, step: 1, defaultValue: 5),
  ],
  'math_trig_toolkit': [
    PhysicsSliderSpecDart(id: 'hypotenuse', symbol: 'c', label: 'Gipotenuza (Kuç moduli)', unit: 'N', min: 5, max: 50, step: 1, defaultValue: 20),
    PhysicsSliderSpecDart(id: 'alpha', symbol: 'α', label: 'Ötkir burçak', unit: '°', min: 5, max: 85, step: 5, defaultValue: 30),
    PhysicsSliderSpecDart(id: 'expN', symbol: 'n', label: '10ⁿ daraja körsatkiçi', unit: '', min: -6, max: 6, step: 1, defaultValue: 3),
  ],
  'vector_addition': [
    PhysicsSliderSpecDart(id: 'a', symbol: 'A', label: 'A vektor moduli', unit: 'N', min: 2, max: 20, step: 1, defaultValue: 6),
    PhysicsSliderSpecDart(id: 'b', symbol: 'B', label: 'B vektor moduli', unit: 'N', min: 2, max: 20, step: 1, defaultValue: 8),
    PhysicsSliderSpecDart(id: 'theta', symbol: 'θ', label: 'Orasidagi burçak', unit: '°', min: 0, max: 180, step: 5, defaultValue: 90),
  ],
  'motion_graphs': [
    PhysicsSliderSpecDart(id: 'x0', symbol: 'x₀', label: 'Boşlanğiç koordinata', unit: 'm', min: 0, max: 20, step: 1, defaultValue: 4),
    PhysicsSliderSpecDart(id: 'v', symbol: 'v', label: 'Tezlik proyeksiyasi', unit: 'm/s', min: -6, max: 10, step: 0.5, defaultValue: 3),
    PhysicsSliderSpecDart(id: 'duration', symbol: 't', label: 'Kuzatuv vaqti', unit: 's', min: 1, max: 10, step: 0.5, defaultValue: 5),
  ],
  'kinematics_1d': [
    PhysicsSliderSpecDart(id: 'v0', symbol: 'v₀', label: 'Boşlanğiç tezlik', unit: 'm/s', min: 0, max: 20, step: 1, defaultValue: 4),
    PhysicsSliderSpecDart(id: 'a', symbol: 'a', label: 'Tezlanish', unit: 'm/s²', min: -4, max: 8, step: 0.5, defaultValue: 2),
    PhysicsSliderSpecDart(id: 'tMax', symbol: 't', label: 'Harakat vaqti', unit: 's', min: 2, max: 10, step: 1, defaultValue: 5),
  ],
  'projectile_freefall': [
    PhysicsSliderSpecDart(id: 'v0', symbol: 'v₀', label: 'Boşlanğiç tezlik', unit: 'm/s', min: 5, max: 30, step: 1, defaultValue: 20),
    PhysicsSliderSpecDart(id: 'alpha', symbol: 'α', label: 'Otiş burçagi', unit: '°', min: 15, max: 90, step: 5, defaultValue: 45),
    PhysicsSliderSpecDart(id: 'g', symbol: 'g', label: 'Erkin tuşiş tezlanişi', unit: 'm/s²', min: 1.6, max: 20, step: 0.2, defaultValue: 10),
  ],
  'newton_dynamics': [
    PhysicsSliderSpecDart(id: 'F', symbol: 'F', label: 'Tortiş kuçi', unit: 'N', min: 0, max: 60, step: 1, defaultValue: 30),
    PhysicsSliderSpecDart(id: 'm', symbol: 'm', label: 'Jism massasi', unit: 'kg', min: 1, max: 15, step: 0.5, defaultValue: 5),
    PhysicsSliderSpecDart(id: 'mu', symbol: 'μ', label: 'Işqalaniş koeffitsiyenti', unit: '', min: 0, max: 0.6, step: 0.05, defaultValue: 0.2),
  ],
  'energy_skate_ramp': [
    PhysicsSliderSpecDart(id: 'm', symbol: 'm', label: 'Massa', unit: 'kg', min: 1, max: 10, step: 0.5, defaultValue: 2),
    PhysicsSliderSpecDart(id: 'h0', symbol: 'h₀', label: 'Boşlanğiç balandlik', unit: 'm', min: 1, max: 12, step: 0.5, defaultValue: 5),
    PhysicsSliderSpecDart(id: 'damping', symbol: 'γ', label: 'Işqalaniş uluşi', unit: '', min: 0, max: 0.3, step: 0.02, defaultValue: 0),
  ],
  'momentum_collisions': [
    PhysicsSliderSpecDart(id: 'm1', symbol: 'm₁', label: '1-aravaça massasi', unit: 'kg', min: 1, max: 10, step: 0.5, defaultValue: 4),
    PhysicsSliderSpecDart(id: 'm2', symbol: 'm₂', label: '2-aravaça massasi', unit: 'kg', min: 1, max: 10, step: 0.5, defaultValue: 2),
    PhysicsSliderSpecDart(id: 'e', symbol: 'e', label: 'Elastiklik (0..1)', unit: '', min: 0, max: 1, step: 0.1, defaultValue: 1),
  ],
  'rotational_statics': [
    PhysicsSliderSpecDart(id: 'm1', symbol: 'm₁', label: 'Çap yuk massasi', unit: 'kg', min: 1, max: 12, step: 0.5, defaultValue: 6),
    PhysicsSliderSpecDart(id: 'd1', symbol: 'd₁', label: 'Çap kuç yelkasi', unit: 'm', min: 0.2, max: 2.0, step: 0.1, defaultValue: 0.8),
    PhysicsSliderSpecDart(id: 'd2', symbol: 'd₂', label: 'Öng kuç yelkasi (m₂=4 kg)', unit: 'm', min: 0.2, max: 2.4, step: 0.1, defaultValue: 1.2),
  ],
  'universal_gravitation': [
    PhysicsSliderSpecDart(id: 'altKm', symbol: 'h', label: 'Orbita balandligi', unit: 'km', min: 0, max: 12800, step: 200, defaultValue: 1600),
    PhysicsSliderSpecDart(id: 'satMassKg', symbol: 'm', label: 'Yöldoş massasi', unit: 'kg', min: 100, max: 2000, step: 100, defaultValue: 500),
    PhysicsSliderSpecDart(id: 'planetMassRatio', symbol: 'M/M⊕', label: 'Sayyora massasi nisbati', unit: 'M⊕', min: 0.5, max: 3.0, step: 0.25, defaultValue: 1.0),
  ],
  'buoyancy_archimedes': [
    PhysicsSliderSpecDart(id: 'rhoObj', symbol: 'ρ_j', label: 'Jism ziçligi', unit: 'kg/m³', min: 200, max: 3000, step: 100, defaultValue: 700),
    PhysicsSliderSpecDart(id: 'rhoFluid', symbol: 'ρ_s', label: 'Suyuqlik ziçligi', unit: 'kg/m³', min: 700, max: 2000, step: 100, defaultValue: 1000),
    PhysicsSliderSpecDart(id: 'volumeL', symbol: 'V', label: 'Jism hajmi', unit: 'L', min: 1, max: 10, step: 0.5, defaultValue: 4),
  ],
  'kinetic_gas_particles': [
    PhysicsSliderSpecDart(id: 'moles', symbol: 'ν', label: 'Modda miqdori', unit: 'mol', min: 0.5, max: 5, step: 0.5, defaultValue: 2),
    PhysicsSliderSpecDart(id: 'tempK', symbol: 'T', label: 'Absolyut harorat', unit: 'K', min: 150, max: 600, step: 10, defaultValue: 300),
    PhysicsSliderSpecDart(id: 'volumeL', symbol: 'V', label: 'Idiş hajmi', unit: 'L', min: 5, max: 30, step: 1, defaultValue: 10),
  ],
  'ideal_gas_laws': [
    PhysicsSliderSpecDart(id: 'volumeL', symbol: 'V', label: 'Gaz hajmi', unit: 'L', min: 2, max: 20, step: 0.5, defaultValue: 8),
    PhysicsSliderSpecDart(id: 'tempK', symbol: 'T', label: 'Harorat', unit: 'K', min: 200, max: 600, step: 10, defaultValue: 320),
    PhysicsSliderSpecDart(id: 'moles', symbol: 'ν', label: 'Modda miqdori', unit: 'mol', min: 0.5, max: 4, step: 0.5, defaultValue: 1.5),
  ],
  'humidity_surface_tension': [
    PhysicsSliderSpecDart(id: 'sigmaMn', symbol: 'σ', label: 'Sirt taranglik koeff.', unit: 'mN/m', min: 20, max: 80, step: 2, defaultValue: 73),
    PhysicsSliderSpecDart(id: 'radiusMm', symbol: 'r', label: 'Kapillyar radiusi', unit: 'mm', min: 0.2, max: 2.0, step: 0.1, defaultValue: 0.5),
    PhysicsSliderSpecDart(id: 'humidityPct', symbol: 'φ', label: 'Nisbiy namlik (20°C)', unit: '%', min: 10, max: 100, step: 5, defaultValue: 60),
  ],
  'solids_elasticity_young': [
    PhysicsSliderSpecDart(id: 'forceKn', symbol: 'F', label: 'Çözuvçi kuç', unit: 'kN', min: 1, max: 40, step: 1, defaultValue: 12),
    PhysicsSliderSpecDart(id: 'areaMm2', symbol: 'S', label: 'Köndalang kesim yuzi', unit: 'mm²', min: 10, max: 100, step: 5, defaultValue: 30),
    PhysicsSliderSpecDart(id: 'youngGpa', symbol: 'E', label: 'Yung moduli', unit: 'GPa', min: 70, max: 210, step: 10, defaultValue: 200),
  ],
  'calorimetry_heating': [
    PhysicsSliderSpecDart(id: 'massKg', symbol: 'm', label: 'Modda massasi', unit: 'kg', min: 0.5, max: 5, step: 0.5, defaultValue: 1),
    PhysicsSliderSpecDart(id: 'powerKw', symbol: 'P', label: 'Isitkiç quvvati', unit: 'kW', min: 0.5, max: 4, step: 0.5, defaultValue: 2),
    PhysicsSliderSpecDart(id: 't0C', symbol: 't₀', label: 'Boşlanğiç harorat', unit: '°C', min: -20, max: 40, step: 5, defaultValue: -10),
  ],
  'thermodynamic_engine': [
    PhysicsSliderSpecDart(id: 'T1', symbol: 'T₁', label: 'Isitkiç harorati', unit: 'K', min: 400, max: 1000, step: 20, defaultValue: 600),
    PhysicsSliderSpecDart(id: 'T2', symbol: 'T₂', label: 'Sovitkiç harorati', unit: 'K', min: 200, max: 390, step: 10, defaultValue: 300),
    PhysicsSliderSpecDart(id: 'Q1', symbol: 'Q₁', label: 'Olingan issiqlik', unit: 'kJ', min: 10, max: 120, step: 5, defaultValue: 80),
  ],
  'coulomb_electric_field': [
    PhysicsSliderSpecDart(id: 'q1', symbol: 'q₁', label: '1-zaryad miqdori', unit: 'μC', min: -10, max: 10, step: 1, defaultValue: 4),
    PhysicsSliderSpecDart(id: 'q2', symbol: 'q₂', label: '2-zaryad miqdori', unit: 'μC', min: -10, max: 10, step: 1, defaultValue: -4),
    PhysicsSliderSpecDart(id: 'distCm', symbol: 'r', label: 'Zaryadlar orasi', unit: 'sm', min: 5, max: 50, step: 1, defaultValue: 20),
  ],
  'capacitor_lab': [
    PhysicsSliderSpecDart(id: 'areaCm2', symbol: 'S', label: 'Qoplama yuzi', unit: 'sm²', min: 50, max: 500, step: 25, defaultValue: 200),
    PhysicsSliderSpecDart(id: 'gapMm', symbol: 'd', label: 'Qoplamalar orasi', unit: 'mm', min: 1, max: 10, step: 0.5, defaultValue: 2),
    PhysicsSliderSpecDart(id: 'voltageV', symbol: 'U', label: 'Kuchlanish', unit: 'V', min: 10, max: 200, step: 10, defaultValue: 100),
  ],
  'ohm_circuit_lab': [
    PhysicsSliderSpecDart(id: 'emf', symbol: 'ℰ', label: 'Manba EYuKi', unit: 'V', min: 3, max: 24, step: 1, defaultValue: 12),
    PhysicsSliderSpecDart(id: 'R', symbol: 'R', label: 'Taşqi qarşilik', unit: 'Ω', min: 1, max: 20, step: 0.5, defaultValue: 4),
    PhysicsSliderSpecDart(id: 'r', symbol: 'r', label: 'Içki qarşilik', unit: 'Ω', min: 0.5, max: 5, step: 0.5, defaultValue: 2),
  ],
  'series_parallel_circuits': [
    PhysicsSliderSpecDart(id: 'R1', symbol: 'R₁', label: '1-rezistor qarşiligi', unit: 'Ω', min: 2, max: 20, step: 1, defaultValue: 6),
    PhysicsSliderSpecDart(id: 'R2', symbol: 'R₂', label: '2-rezistor qarşiligi', unit: 'Ω', min: 2, max: 20, step: 1, defaultValue: 12),
    PhysicsSliderSpecDart(id: 'mode', symbol: 'M', label: 'Ulaş (0=ketma-ket, 1=parallel)', unit: '', min: 0, max: 1, step: 1, defaultValue: 0),
  ],
  'kirchhoff_networks': [
    PhysicsSliderSpecDart(id: 'E1', symbol: 'ℰ₁', label: '1-manba EYuKi (R₁=4 Ω)', unit: 'V', min: 2, max: 24, step: 1, defaultValue: 12),
    PhysicsSliderSpecDart(id: 'E2', symbol: 'ℰ₂', label: '2-manba EYuKi (R₂=6 Ω)', unit: 'V', min: 0, max: 24, step: 1, defaultValue: 6),
    PhysicsSliderSpecDart(id: 'R3', symbol: 'R₃', label: 'Markaziy qarşilik', unit: 'Ω', min: 2, max: 20, step: 1, defaultValue: 4),
  ],
  'current_in_media_electrolysis': [
    PhysicsSliderSpecDart(id: 'currentA', symbol: 'I', label: 'Elektroliz tok kuçi', unit: 'A', min: 0.5, max: 10, step: 0.5, defaultValue: 4),
    PhysicsSliderSpecDart(id: 'timeMin', symbol: 't', label: 'Elektroliz vaqti', unit: 'min', min: 5, max: 60, step: 5, defaultValue: 25),
    PhysicsSliderSpecDart(id: 'kMgPerC', symbol: 'k', label: 'Elektrokimyoviy ekvivalent', unit: 'mg/C', min: 0.1, max: 1.2, step: 0.01, defaultValue: 0.33),
  ],
  'magnetic_induction': [
    PhysicsSliderSpecDart(id: 'B', symbol: 'B', label: 'Magnit induksiyasi', unit: 'T', min: 0.1, max: 2.0, step: 0.1, defaultValue: 0.8),
    PhysicsSliderSpecDart(id: 'turns', symbol: 'N', label: 'Öramlar soni', unit: 'ta', min: 50, max: 500, step: 25, defaultValue: 200),
    PhysicsSliderSpecDart(id: 'omega', symbol: 'ω', label: 'Harakat çastotasi', unit: 'rad/s', min: 1, max: 15, step: 0.5, defaultValue: 5),
  ],
  'ac_transformer_lab': [
    PhysicsSliderSpecDart(id: 'freqHz', symbol: 'f', label: 'Özgaruvçan tok çastotasi', unit: 'Hz', min: 20, max: 150, step: 5, defaultValue: 50),
    PhysicsSliderSpecDart(id: 'indMh', symbol: 'L', label: 'Yuklama induktivligi', unit: 'mH', min: 20, max: 200, step: 10, defaultValue: 100),
    PhysicsSliderSpecDart(id: 'turnsRatio', symbol: 'N₂/N₁', label: 'Transformator öramlar nisbati', unit: '', min: 0.2, max: 3.0, step: 0.2, defaultValue: 2.0),
  ],
  'harmonic_oscillator': [
    PhysicsSliderSpecDart(id: 'm', symbol: 'm', label: 'Yuk massasi', unit: 'kg', min: 0.2, max: 5.0, step: 0.2, defaultValue: 1.0),
    PhysicsSliderSpecDart(id: 'k', symbol: 'k', label: 'Prujina bikirligi', unit: 'N/m', min: 5, max: 100, step: 5, defaultValue: 25),
    PhysicsSliderSpecDart(id: 'ampCm', symbol: 'A', label: 'Amplituda', unit: 'sm', min: 2, max: 20, step: 1, defaultValue: 10),
  ],
  'resonance_damping': [
    PhysicsSliderSpecDart(id: 'omega0', symbol: 'ω₀', label: 'Xususiy çastota', unit: 'rad/s', min: 2, max: 10, step: 0.5, defaultValue: 6),
    PhysicsSliderSpecDart(id: 'omega', symbol: 'ω', label: 'Majburlovçi çastota', unit: 'rad/s', min: 1, max: 12, step: 0.25, defaultValue: 6),
    PhysicsSliderSpecDart(id: 'beta', symbol: 'β', label: 'Söniş koeffitsiyenti', unit: 's⁻¹', min: 0.3, max: 3.0, step: 0.1, defaultValue: 0.6),
  ],
  'wave_propagation': [
    PhysicsSliderSpecDart(id: 'freq', symbol: 'f', label: 'Tölqin çastotasi', unit: 'Hz', min: 0.5, max: 5.0, step: 0.25, defaultValue: 2.0),
    PhysicsSliderSpecDart(id: 'speed', symbol: 'v', label: 'Tölqin tezligi', unit: 'm/s', min: 2, max: 20, step: 1, defaultValue: 8),
    PhysicsSliderSpecDart(id: 'ampCm', symbol: 'A', label: 'Amplituda', unit: 'sm', min: 2, max: 15, step: 1, defaultValue: 6),
  ],
  'lc_electromagnetic_wave': [
    PhysicsSliderSpecDart(id: 'indMh', symbol: 'L', label: 'Ğaltak induktivligi', unit: 'mH', min: 1, max: 50, step: 1, defaultValue: 10),
    PhysicsSliderSpecDart(id: 'capUf', symbol: 'C', label: 'Kondensator siğimi', unit: 'μF', min: 1, max: 50, step: 1, defaultValue: 10),
    PhysicsSliderSpecDart(id: 'umV', symbol: 'U_m', label: 'Maksimal kuçlaniş', unit: 'V', min: 5, max: 50, step: 5, defaultValue: 20),
  ],
  'snell_refraction': [
    PhysicsSliderSpecDart(id: 'alpha', symbol: 'α', label: 'Tuşiş burçagi', unit: '°', min: 0, max: 85, step: 1, defaultValue: 35),
    PhysicsSliderSpecDart(id: 'n1', symbol: 'n₁', label: '1-muhit sindiriş körsatkiçi', unit: '', min: 1.0, max: 2.0, step: 0.05, defaultValue: 1.0),
    PhysicsSliderSpecDart(id: 'n2', symbol: 'n₂', label: '2-muhit sindiriş körsatkiçi', unit: '', min: 1.0, max: 2.0, step: 0.05, defaultValue: 1.5),
  ],
  'spherical_mirror_lab': [
    PhysicsSliderSpecDart(id: 'radiusCm', symbol: 'R', label: 'Egrilik radiusi (+botiq, −qavariq)', unit: 'sm', min: -50, max: 50, step: 2, defaultValue: 24),
    PhysicsSliderSpecDart(id: 'objDistCm', symbol: 'd', label: 'Buyumgaça masofa', unit: 'sm', min: 6, max: 60, step: 1, defaultValue: 36),
    PhysicsSliderSpecDart(id: 'objHeightCm', symbol: 'h', label: 'Buyum balandligi', unit: 'sm', min: 2, max: 10, step: 0.5, defaultValue: 4),
  ],
  'thin_lens_optics': [
    PhysicsSliderSpecDart(id: 'focalCm', symbol: 'F', label: 'Fokus (+yiğuvçi, −soçuvçi)', unit: 'sm', min: -25, max: 25, step: 1, defaultValue: 12),
    PhysicsSliderSpecDart(id: 'objDistCm', symbol: 'd', label: 'Buyumgaça masofa', unit: 'sm', min: 6, max: 60, step: 1, defaultValue: 24),
    PhysicsSliderSpecDart(id: 'objHeightCm', symbol: 'h', label: 'Buyum balandligi', unit: 'sm', min: 2, max: 10, step: 0.5, defaultValue: 4),
  ],
  'double_slit_interference': [
    PhysicsSliderSpecDart(id: 'lambdaNm', symbol: 'λ', label: 'Tölqin uzunligi', unit: 'nm', min: 400, max: 700, step: 10, defaultValue: 550),
    PhysicsSliderSpecDart(id: 'slitMm', symbol: 'd', label: 'Tirqişlar orasi', unit: 'mm', min: 0.1, max: 1.0, step: 0.05, defaultValue: 0.25),
    PhysicsSliderSpecDart(id: 'screenM', symbol: 'L', label: 'Ekrangaça masofa', unit: 'm', min: 0.5, max: 3.0, step: 0.1, defaultValue: 1.5),
  ],
  'polarization_malus': [
    PhysicsSliderSpecDart(id: 'theta', symbol: 'θ', label: 'Analizator burçagi', unit: '°', min: 0, max: 180, step: 5, defaultValue: 45),
    PhysicsSliderSpecDart(id: 'I0', symbol: 'I₀', label: 'Boşlanğiç intensivlik', unit: 'W/m²', min: 20, max: 200, step: 10, defaultValue: 100),
  ],
  'relativistic_kinematics': [
    PhysicsSliderSpecDart(id: 'beta', symbol: 'β', label: 'Tezlik uluşi (v/c)', unit: 'c', min: 0, max: 0.98, step: 0.02, defaultValue: 0.6),
    PhysicsSliderSpecDart(id: 'dt0', symbol: 'Δt₀', label: 'Xususiy vaqt', unit: 's', min: 1, max: 20, step: 1, defaultValue: 10),
    PhysicsSliderSpecDart(id: 'l0', symbol: 'l₀', label: 'Xususiy uzunlik', unit: 'm', min: 10, max: 100, step: 5, defaultValue: 50),
  ],
  'relativistic_energy': [
    PhysicsSliderSpecDart(id: 'beta', symbol: 'β', label: 'Zarraça tezligi (v/c)', unit: 'c', min: 0, max: 0.98, step: 0.02, defaultValue: 0.8),
    PhysicsSliderSpecDart(id: 'E0', symbol: 'E₀', label: 'Tinçlikdagi energiya', unit: 'MeV', min: 0.5, max: 50, step: 0.5, defaultValue: 10),
  ],
  'photoelectric_effect': [
    PhysicsSliderSpecDart(id: 'lambda', symbol: 'λ', label: 'Tölqin uzunligi', unit: 'nm', min: 200, max: 700, step: 10, defaultValue: 350),
    PhysicsSliderSpecDart(id: 'workFn', symbol: 'A_ch', label: 'Çiqiş işi', unit: 'eV', min: 1.8, max: 4.8, step: 0.1, defaultValue: 2.3),
    PhysicsSliderSpecDart(id: 'intensity', symbol: 'J', label: 'Intensivlik', unit: '%', min: 10, max: 100, step: 10, defaultValue: 60),
  ],
  'bohr_atom_levels': [
    PhysicsSliderSpecDart(id: 'nHigh', symbol: 'n₂', label: 'Yuqori energetik sath', unit: '', min: 2, max: 6, step: 1, defaultValue: 3),
    PhysicsSliderSpecDart(id: 'nLow', symbol: 'n₁', label: 'Quyi energetik sath', unit: '', min: 1, max: 5, step: 1, defaultValue: 2),
    PhysicsSliderSpecDart(id: 'mode', symbol: 'M', label: 'Jarayon (0=nurlaniş, 1=yutiliş)', unit: '', min: 0, max: 1, step: 1, defaultValue: 0),
  ],
  'radioactive_decay': [
    PhysicsSliderSpecDart(id: 'N0', symbol: 'N₀', label: 'Boşlanğiç yadrolar', unit: 'ta', min: 100, max: 1000, step: 50, defaultValue: 800),
    PhysicsSliderSpecDart(id: 'halfLife', symbol: 'T_½', label: 'Yarim yemiriliş davri', unit: 'soat', min: 1, max: 20, step: 1, defaultValue: 5),
    PhysicsSliderSpecDart(id: 'timeH', symbol: 't', label: 'Kuzatuv vaqti', unit: 'soat', min: 0, max: 60, step: 1, defaultValue: 15),
  ],
  'nuclear_fission_fusion': [
    PhysicsSliderSpecDart(id: 'rodPct', symbol: 'u', label: 'Boşqaruv sterjenlari', unit: '%', min: 0, max: 100, step: 5, defaultValue: 50),
    PhysicsSliderSpecDart(id: 'fuelMassG', symbol: 'm', label: 'Uran-235 massasi', unit: 'g', min: 0.5, max: 10, step: 0.5, defaultValue: 2.35),
    PhysicsSliderSpecDart(id: 'generations', symbol: 'n', label: 'Böliniş avlodlari', unit: 'ta', min: 1, max: 10, step: 1, defaultValue: 6),
  ],
};

List<PhysicsSliderSpecDart> getPhysicsSliders(String simKind) =>
    _sliderCatalog[simKind] ?? _sliderCatalog['measurement_si']!;

Map<String, double> getDefaultPhysicsParamsDart(String simKind) => {
  for (final s in getPhysicsSliders(simKind)) s.id: s.defaultValue,
};

String _fmt(double n, [int digits = 2]) {
  if (!n.isFinite) return '0';
  final abs = n.abs();
  if (abs == 0) return '0';
  if (abs >= 10000 || abs < 0.001) return n.toStringAsExponential(2);
  final fixed = n.toStringAsFixed(digits);
  if (!fixed.contains('.')) return fixed;
  return fixed.replaceFirst(RegExp(r'\.?0+$'), '');
}

PhysicsReadoutDart _ro(
  String symbol,
  String label,
  double raw,
  String unit, [
  int digits = 2,
  bool highlight = false,
]) => PhysicsReadoutDart(
  symbol: symbol,
  label: label,
  rawValue: raw.isFinite ? raw : 0,
  value: _fmt(raw, digits),
  unit: unit,
  highlight: highlight,
);

List<Offset> _sample(
  double xMin,
  double xMax,
  int steps,
  double Function(double x) fn,
) {
  final count = math.max(8, steps);
  return List<Offset>.generate(count + 1, (i) {
    final x = xMin + ((xMax - xMin) * i) / count;
    final y = fn(x);
    return Offset(x, y.isFinite ? y : 0);
  }, growable: false);
}

PhysicsGraphModelDart _graph(
  String title,
  String xLabel,
  String yLabel,
  double xMin,
  double xMax,
  List<Offset> points,
  Offset active,
  String activeLabel, {
  double? yMinOverride,
  double? yMaxOverride,
  List<Offset>? secondaryPoints,
  String? secondaryLabel,
}) {
  final ys = <double>[
    for (final pt in points) pt.dy,
    if (secondaryPoints != null)
      for (final pt in secondaryPoints) pt.dy,
    active.dy,
    0,
  ];
  var yMin = yMinOverride ?? ys.reduce(math.min);
  var yMax = yMaxOverride ?? ys.reduce(math.max);
  if ((yMax - yMin).abs() < 1e-6) {
    yMin -= 1;
    yMax += 1;
  } else {
    final pad = (yMax - yMin) * 0.08;
    if (yMaxOverride == null) yMax += pad;
    if (yMinOverride == null && yMin < 0) yMin -= pad;
  }
  final safeXMax = xMax > xMin ? xMax : xMin + 1;
  return PhysicsGraphModelDart(
    title: title,
    xLabel: xLabel,
    yLabel: yLabel,
    xMin: xMin,
    xMax: safeXMax,
    yMin: yMin,
    yMax: yMax,
    points: points,
    secondaryPoints: secondaryPoints,
    secondaryLabel: secondaryLabel,
    activePoint: Offset(
      active.dx.clamp(xMin, safeXMax),
      active.dy.isFinite ? active.dy : 0,
    ),
    activeLabel: activeLabel,
  );
}

PhysicsSimulationOutputDart evaluatePhysicsSimulationDart(
  String simKind,
  Map<String, double> rawParams, {
  double timeSeconds = 0,
}) {
  final defaults = getDefaultPhysicsParamsDart(simKind);
  double p(String key) {
    final v = rawParams[key];
    if (v != null && v.isFinite) return v;
    return defaults[key] ?? 0;
  }

  final t = timeSeconds.isFinite && timeSeconds > 0 ? timeSeconds : 0.0;

  switch (simKind) {
    case 'measurement_error':
      final l0 = p('trueLengthMm');
      final stepMm = math.max(0.1, p('scaleStepMm'));
      final n = math.max(1, p('trials').round());
      final absErr = stepMm / 2;
      final effErr = absErr / math.sqrt(n / 3);
      final relPct = (absErr / math.max(l0, 1)) * 100;
      return PhysicsSimulationOutputDart(
        simKind: simKind,
        timeSeconds: t,
        readouts: [
          _ro('L̄', 'Örtaça qiymat', l0, 'mm', 2),
          _ro('ΔL', 'Absolyut noaniqlik', absErr, 'mm', 2, true),
          _ro('ε', 'Nisbiy noaniqlik', relPct, '%', 2, true),
          _ro('σ_N', 'Takroriy aniqlik', effErr, 'mm', 3),
        ],
        graph: _graph(
          'Nisbiy noaniqlik ε(L)',
          'L (mm)',
          'ε (%)',
          20,
          120,
          _sample(20, 120, 25, (l) => (absErr / l) * 100),
          Offset(l0, relPct),
          'ε = ${_fmt(relPct, 2)}%',
        ),
        statusText:
            'L = (${_fmt(l0, 1)} ± ${_fmt(absErr, 2)}) mm, ε = ${_fmt(relPct, 2)}%',
        scene: {'L0': l0, 'absErr': absErr, 'ratio': (l0 / 120).clamp(0.1, 1.0)},
      );

    case 'vector_addition':
      final a = p('a');
      final b = p('b');
      final deg = p('theta');
      final rad = deg * math.pi / 180;
      final rx = a + b * math.cos(rad);
      final ry = b * math.sin(rad);
      final r = math.sqrt(rx * rx + ry * ry);
      return PhysicsSimulationOutputDart(
        simKind: simKind,
        timeSeconds: t,
        readouts: [
          _ro('R', 'Natijaviy |A+B|', r, 'N', 2, true),
          _ro('R_x', 'X proyeksiya', rx, 'N', 2),
          _ro('R_y', 'Y proyeksiya', ry, 'N', 2),
        ],
        graph: _graph(
          'Natijaviy vektor moduli R(θ)',
          'θ (°)',
          'R (N)',
          0,
          180,
          _sample(
            0,
            180,
            30,
            (d) => math.sqrt(
              a * a + b * b + 2 * a * b * math.cos(d * math.pi / 180),
            ),
          ),
          Offset(deg, r),
          'R = ${_fmt(r, 2)} N',
          yMinOverride: 0,
        ),
        statusText:
            '|A−B| = ${_fmt((a - b).abs())} N ≤ R ≤ A+B = ${_fmt(a + b)} N',
        scene: {'A': a, 'B': b, 'theta': deg, 'Rx': rx, 'Ry': ry, 'R': r},
      );

    case 'motion_graphs':
      final x0 = p('x0');
      final v = p('v');
      final dur = math.max(1.0, p('duration'));
      final tCur = t > 0 ? math.min(t % (dur + 0.5), dur) : dur;
      final xCur = x0 + v * tCur;
      return PhysicsSimulationOutputDart(
        simKind: simKind,
        timeSeconds: t,
        readouts: [
          _ro('x(t)', 'Koordinata', xCur, 'm', 2, true),
          _ro('Δx', 'Köçiş', v * tCur, 'm', 2),
          _ro('s', 'Yöl', v.abs() * tCur, 'm', 2, true),
        ],
        graph: _graph(
          'Koordinata grafigi x(t) = x₀ + v·t',
          't (s)',
          'x (m)',
          0,
          dur,
          _sample(0, dur, 20, (tau) => x0 + v * tau),
          Offset(tCur, xCur),
          '${_fmt(xCur, 1)} m',
        ),
        statusText: v >= 0
            ? 'Musbat qiyalik: OX yönalişida tekis harakat.'
            : 'Manfiy qiyalik: OX ga teskari yönalişda harakat.',
        scene: {'xCur': xCur, 'vCur': v, 'a': 0.0},
      );

    case 'kinematics_1d':
      final v0 = p('v0');
      final a = p('a');
      final tMax = math.max(1.0, p('tMax'));
      final tCur = t > 0 ? math.min(t % (tMax + 0.5), tMax) : tMax;
      final vCur = v0 + a * tCur;
      final xCur = v0 * tCur + 0.5 * a * tCur * tCur;
      return PhysicsSimulationOutputDart(
        simKind: simKind,
        timeSeconds: t,
        readouts: [
          _ro('x(t)', 'Köçiş', xCur, 'm', 2, true),
          _ro('v(t)', 'Oniy tezlik', vCur, 'm/s', 2, true),
          _ro('a', 'Tezlanish', a, 'm/s²', 2),
        ],
        graph: _graph(
          'x(t) = v₀t + ½at²',
          't (s)',
          'x (m)',
          0,
          tMax,
          _sample(0, tMax, 25, (tau) => v0 * tau + 0.5 * a * tau * tau),
          Offset(tCur, xCur),
          '${_fmt(xCur, 1)} m',
        ),
        statusText: a.abs() < 1e-6
            ? 'a = 0: tekis töğri çiziqli harakat (tezlik özgarmas).'
            : vCur * a > 1e-6
            ? 'Tezlanuvçan harakat: tezlik va tezlaniş yönalişi mos, tezlik moduli ortmoqda.'
            : vCur * a < -1e-6
            ? 'Sekinlanuvçan harakat: tezlik va tezlaniş qarama-qarşi, tormozlaniş kuzatilmoqda.'
            : 'Oniy töxtaş (buriliş) nuqtasi: v(t) = 0 m/s, ammo a ≠ 0.',
        scene: {'xCur': xCur, 'vCur': vCur, 'a': a},
      );

    case 'projectile_freefall':
      final v0 = p('v0');
      final alpha = p('alpha');
      final g = math.max(0.5, p('g'));
      final rad = alpha * math.pi / 180;
      final vx = v0 * math.cos(rad);
      final vy = v0 * math.sin(rad);
      final tFl = (2 * vy) / g;
      final hMax = (vy * vy) / (2 * g);
      final rangeL = vx * tFl;
      final tCur = t > 0 ? math.min(t % (tFl + 0.4), tFl) : tFl * 0.5;
      final xCur = vx * tCur;
      final yCur = math.max(0.0, vy * tCur - 0.5 * g * tCur * tCur);
      return PhysicsSimulationOutputDart(
        simKind: simKind,
        timeSeconds: t,
        readouts: [
          _ro('H_max', 'Maks. balandlik', hMax, 'm', 2, true),
          _ro('L', 'Uçiş uzoqligi', rangeL, 'm', 2, true),
          _ro('t_uch', 'Uçiş vaqti', tFl, 's', 2),
        ],
        graph: _graph(
          'Trayektoriya y(x)',
          'x (m)',
          'y (m)',
          0,
          math.max(rangeL, 5),
          _sample(0, math.max(rangeL, 0.01), 28, (x) {
            if (vx < 1e-4) return 0;
            final tau = x / vx;
            return math.max(0, vy * tau - 0.5 * g * tau * tau);
          }),
          Offset(xCur, yCur),
          'H=${_fmt(yCur, 1)} m',
          yMinOverride: 0,
        ),
        statusText: alpha == 45
            ? 'α = 45°: gorizontal uçiş uzoqligi maksimal!'
            : 'Gorizontal tezlik v_x = ${_fmt(vx, 1)} m/s özgarmas.',
        scene: {
          'rangeL': rangeL,
          'hMax': hMax,
          'xCur': xCur,
          'yCur': yCur,
          'vx': vx,
          'vyCur': vy - g * tCur,
        },
      );

    case 'newton_dynamics':
      final f = p('F');
      final m = math.max(0.5, p('m'));
      final mu = math.max(0.0, p('mu'));
      final fMax = mu * m * 10;
      final fNet = math.max(0.0, f - fMax);
      final a = fNet / m;
      return PhysicsSimulationOutputDart(
        simKind: simKind,
        timeSeconds: t,
        readouts: [
          _ro('a', 'Tezlanish', a, 'm/s²', 2, true),
          _ro('F_nat', 'Natijaviy kuç', fNet, 'N', 2, true),
          _ro('f_ishq', 'Ishqalanish', math.min(f, fMax), 'N', 2),
        ],
        graph: _graph(
          'Tezlaniş grafigi a(F)',
          'F (N)',
          'a (m/s²)',
          0,
          60,
          _sample(0, 60, 28, (force) => math.max(0.0, force - fMax) / m),
          Offset(f, a),
          'a = ${_fmt(a, 2)} m/s²',
          yMinOverride: 0,
        ),
        statusText: a > 0
            ? 'F > f_max: jism a = ${_fmt(a, 2)} m/s² tezlaniş oldi.'
            : 'F ≤ f_max: tinçlikdagi işqalaniş kuçni muvozanatladi.',
        scene: {
          'F': f,
          'm': m,
          'fActual': math.min(f, fMax),
          'a': a,
          'xDisp': 0.5 * a * math.pow(t % 4, 2).toDouble(),
        },
      );

    case 'energy_skate_ramp':
      final m = math.max(0.5, p('m'));
      final h0 = math.max(0.5, p('h0'));
      final damp = math.max(0.0, p('damping'));
      final eTot = m * 10 * h0;
      final phase = t > 0 ? t : 1.0;
      final qHeat = eTot * (damp > 0 ? math.min(0.95, 1 - math.exp(-damp * phase)) : 0);
      final eMech = eTot - qHeat;
      final osc = math.cos(1.6 * phase);
      final hCur = (eMech / (m * 10)) * osc * osc;
      final ep = m * 10 * hCur;
      final ek = math.max(0.0, eMech - ep);
      return PhysicsSimulationOutputDart(
        simKind: simKind,
        timeSeconds: t,
        readouts: [
          _ro('E_p', 'Potensial energiya', ep, 'J', 1, true),
          _ro('E_k', 'Kinetik energiya', ek, 'J', 1, true),
          _ro('E_töla', 'Töla energiya', eTot, 'J', 1),
        ],
        graph: _graph(
          'Energiya aylanişi E_p(h) va E_k(h)',
          'h (m)',
          'E (J)',
          0,
          h0,
          _sample(0, h0, 20, (h) => m * 10 * h),
          Offset(hCur, ep),
          'E_p = ${_fmt(ep, 1)} J',
          yMinOverride: 0,
          secondaryPoints: _sample(0, h0, 20, (h) => math.max(0, eMech - m * 10 * h)),
          secondaryLabel: 'E_k (J)',
        ),
        statusText: damp == 0
            ? 'E_k + E_p = const (töliq mexanik energiya saqlanadi).'
            : 'Işqalaniş tufayli Q = ${_fmt(qHeat, 1)} J issiqlik ajraldi.',
        scene: {
          'eTotal': eTot,
          'ep': ep,
          'ek': ek,
          'qHeat': qHeat,
          'osc': osc,
        },
      );

    case 'momentum_collisions':
      final m1 = math.max(0.5, p('m1'));
      final m2 = math.max(0.5, p('m2'));
      final e = p('e').clamp(0.0, 1.0);
      const v10 = 6.0;
      const v20 = -2.0;
      final p0 = m1 * v10 + m2 * v20;
      final v1f = (p0 - m2 * e * (v10 - v20)) / (m1 + m2);
      final v2f = (p0 + m1 * e * (v10 - v20)) / (m1 + m2);
      final ek0 = 0.5 * m1 * v10 * v10 + 0.5 * m2 * v20 * v20;
      final dEk = math.max(0.0, ek0 - (0.5 * m1 * v1f * v1f + 0.5 * m2 * v2f * v2f));
      return PhysicsSimulationOutputDart(
        simKind: simKind,
        timeSeconds: t,
        readouts: [
          _ro('p₀=p₁', 'Saqlangan impuls', p0, 'kg·m/s', 2, true),
          _ro('v₁\'', '1-aravaça tezligi', v1f, 'm/s', 2),
          _ro('v₂\'', '2-aravaça tezligi', v2f, 'm/s', 2),
          _ro('ΔE_k', 'Yöqolgan E_k', dEk, 'J', 2, true),
        ],
        graph: _graph(
          'Yöqolgan kinetik energiya ΔE_k(e)',
          'e',
          'ΔE_k (J)',
          0,
          1,
          _sample(0, 1, 20, (rest) {
            final u1 = (p0 - m2 * rest * (v10 - v20)) / (m1 + m2);
            final u2 = (p0 + m1 * rest * (v10 - v20)) / (m1 + m2);
            return math.max(0.0, ek0 - (0.5 * m1 * u1 * u1 + 0.5 * m2 * u2 * u2));
          }),
          Offset(e, dEk),
          'ΔE_k = ${_fmt(dEk, 1)} J',
          yMinOverride: 0,
        ),
        statusText: 'Yopiq tizim impulsi özgarmaydi: p₀ = p₁ = ${_fmt(p0, 2)} kg·m/s.',
        scene: {
          'm1': m1,
          'm2': m2,
          'v1f': v1f,
          'v2f': v2f,
          'phase': t % 4,
          'collided': (t % 4) >= 1.6 ? 1.0 : 0.0,
        },
      );

    case 'buoyancy_archimedes':
      final rhoObj = p('rhoObj');
      final rhoFl = math.max(100.0, p('rhoFluid'));
      final vol = p('volumeL') / 1000;
      final fg = rhoObj * vol * 10;
      final sub = rhoObj <= rhoFl ? rhoObj / rhoFl : 1.0;
      final fa = rhoFl * (vol * sub) * 10;
      return PhysicsSimulationOutputDart(
        simKind: simKind,
        timeSeconds: t,
        readouts: [
          _ro('F_A', 'Arximed kuçi', fa, 'N', 2, true),
          _ro('F_g', 'Oğirlik kuçi', fg, 'N', 2),
          _ro('η_bot', 'Botiş uluşi', sub * 100, '%', 1, true),
        ],
        graph: _graph(
          'Botiş uluşi η(ρ_j)',
          'ρ_j (kg/m³)',
          'Botiş (%)',
          200,
          3000,
          _sample(200, 3000, 28, (ro) => math.min(100.0, (ro / rhoFl) * 100)),
          Offset(rhoObj, sub * 100),
          '${_fmt(sub * 100, 1)}%',
          yMinOverride: 0,
          yMaxOverride: 105,
        ),
        statusText: rhoObj <= rhoFl
            ? 'Jism suzmoqda (${_fmt(sub * 100, 1)}% qismi botgan).'
            : 'ρ_j > ρ_s: jism çökadi, suyuqlikdagi vazni ${_fmt(fg - fa, 1)} N.',
        scene: {
          'subRatio': sub,
          'floats': rhoObj <= rhoFl ? 1.0 : 0.0,
          'fa': fa,
          'fg': fg,
        },
      );

    case 'kinetic_gas_particles':
      final nu = p('moles');
      final temp = p('tempK');
      final volM3 = math.max(0.001, p('volumeL') / 1000);
      final pKpa = (nu * 8.31 * temp) / volM3 / 1000;
      final vRms = math.sqrt((3 * 8.31 * temp) / 0.028);
      return PhysicsSimulationOutputDart(
        simKind: simKind,
        timeSeconds: t,
        readouts: [
          _ro('p', 'Gaz bosimi', pKpa, 'kPa', 1, true),
          _ro('v_kv', 'Örtaça kv. tezlik', vRms, 'm/s', 0, true),
          _ro('T', 'Harorat', temp, 'K', 0),
        ],
        graph: _graph(
          'Izoxorik bosim p(T)',
          'T (K)',
          'p (kPa)',
          150,
          600,
          _sample(150, 600, 25, (tk) => (nu * 8.31 * tk) / volM3 / 1000),
          Offset(temp, pKpa),
          '${_fmt(pKpa, 1)} kPa',
          yMinOverride: 0,
        ),
        statusText: 'Molekulalar örtaça kvadratik tezligi √T ga proporsional.',
        scene: {'T': temp, 'pistonRatio': (p('volumeL') / 30).clamp(0.15, 1.0)},
      );

    case 'ideal_gas_laws':
      final volL = math.max(1.0, p('volumeL'));
      final temp = p('tempK');
      final nu = p('moles');
      final pKpa = (nu * 8.31 * temp) / (volL / 1000) / 1000;
      return PhysicsSimulationOutputDart(
        simKind: simKind,
        timeSeconds: t,
        readouts: [
          _ro('p', 'Gaz bosimi', pKpa, 'kPa', 1, true),
          _ro('p·V', 'νRT köpaytmasi', (nu * 8.31 * temp) / 1000, 'kJ', 2, true),
          _ro('U', 'Içki energiya', 1.5 * nu * 8.31 * temp / 1000, 'kJ', 2),
        ],
        graph: _graph(
          'Boyl–Mariott izotermasi p(V)',
          'V (L)',
          'p (kPa)',
          2,
          20,
          _sample(2, 20, 28, (v) => (nu * 8.31 * temp) / (v / 1000) / 1000),
          Offset(volL, pKpa),
          '${_fmt(pKpa, 0)} kPa',
          yMinOverride: 0,
        ),
        statusText: 'T = const da hajm kamaysa bosim p ~ 1/V böyiça ortadi.',
        scene: {'T': temp, 'pistonRatio': (volL / 20).clamp(0.1, 1.0)},
      );

    case 'calorimetry_heating':
      final m = p('massKg');
      final pKw = math.max(0.2, p('powerKw'));
      final t0 = p('t0C');
      final qIce = t0 < 0 ? m * 2.1 * (-t0) : 0.0;
      final qMelt = t0 < 0 ? m * 330.0 : 0.0;
      final qWater = m * 4.2 * (100 - math.max(0.0, t0));
      final qTot = qIce + qMelt + qWater;
      double tempAt(double q) {
        if (t0 < 0) {
          if (q <= qIce) return t0 + q / (m * 2.1);
          if (q <= qIce + qMelt) return 0;
          return math.min(100.0, (q - qIce - qMelt) / (m * 4.2));
        }
        return math.min(100.0, t0 + q / (m * 4.2));
      }
      final qCur = t > 0 ? math.min((t * 35) % (qTot + 20), qTot) : qTot * 0.6;
      final tCur = tempAt(qCur);
      return PhysicsSimulationOutputDart(
        simKind: simKind,
        timeSeconds: t,
        readouts: [
          _ro('Q_jami', '100°C gaça issiqlik', qTot, 'kJ', 1, true),
          _ro('τ', 'Qaynaş vaqti', qTot / pKw, 's', 0, true),
          _ro('t_jor', 'Joriy harorat', tCur, '°C', 1),
        ],
        graph: _graph(
          'Isiş va eriş grafigi t(Q)',
          'Q (kJ)',
          't (°C)',
          0,
          math.max(qTot, 10),
          _sample(0, math.max(qTot, 10), 36, tempAt),
          Offset(qCur, tCur),
          '${_fmt(tCur, 1)} °C',
        ),
        statusText: t0 < 0
            ? '0 °C dagi gorizontal qism — muz eriş jarayoni (harorat özgarmaydi).'
            : 'Suyuqlik Q = c·m·Δt qonuni böyiça çiziqli isimoqda.',
        scene: {'tCurC': tCur, 'powerKw': pKw},
      );

    case 'thermodynamic_engine':
      final t1 = math.max(400.0, p('T1'));
      final t2 = math.min(t1 - 10, p('T2'));
      final q1 = p('Q1');
      final eta = ((t1 - t2) / t1) * 100;
      final work = (eta / 100) * q1;
      return PhysicsSimulationOutputDart(
        simKind: simKind,
        timeSeconds: t,
        readouts: [
          _ro('η_max', 'Karno FIKi', eta, '%', 1, true),
          _ro('A', 'Foydali iş', work, 'kJ', 2, true),
          _ro('Q₂', 'Sovitkiçga issiqlik', q1 - work, 'kJ', 2),
        ],
        graph: _graph(
          'Karno FIKi η(T₁)',
          'T₁ (K)',
          'η (%)',
          400,
          1000,
          _sample(400, 1000, 25, (hot) => ((hot - t2) / hot) * 100),
          Offset(t1, eta),
          'η = ${_fmt(eta, 1)}%',
          yMinOverride: 0,
          yMaxOverride: 100,
        ),
        statusText: 'Energiya balansi: Q₁ = A + Q₂.',
        scene: {'T1': t1, 'T2': t2, 'Q1': q1, 'A': work, 'eta': eta},
      );

    case 'coulomb_electric_field':
      final q1 = p('q1');
      final q2 = p('q2');
      final rM = math.max(0.02, p('distCm') / 100);
      final force = (9e9 * (q1 * 1e-6 * q2 * 1e-6).abs()) / (rM * rM);
      final field = (9e9 * (q1 * 1e-6).abs()) / (rM * rM) / 1000;
      return PhysicsSimulationOutputDart(
        simKind: simKind,
        timeSeconds: t,
        readouts: [
          _ro('F', 'Kulon kuçi', force, 'N', 2, true),
          _ro('E₁', 'Maydon kuçlanganligi', field, 'kV/m', 1, true),
          _ro('r', 'Masofa (SI)', rM, 'm', 2),
        ],
        graph: _graph(
          'Kulon qonuni F(r) ~ 1/r²',
          'r (sm)',
          'F (N)',
          5,
          50,
          _sample(5, 50, 28, (cm) {
            final rm = cm / 100;
            return (9e9 * (q1 * 1e-6 * q2 * 1e-6).abs()) / (rm * rm);
          }),
          Offset(p('distCm'), force),
          '${_fmt(force, 2)} N',
          yMinOverride: 0,
        ),
        statusText: q1 == 0 || q2 == 0
            ? 'Zaryadlardan biri 0 bölsa Kulon kuçi F = 0 N.'
            : q1 * q2 < 0
            ? 'Qarama-qarşi işorali zaryadlar tortişadi.'
            : 'Bir xil işorali zaryadlar itarişadi.',
        scene: {
          'q1': q1,
          'q2': q2,
          'distCm': p('distCm'),
          'attractive': q1 * q2 < 0 ? 1.0 : 0.0,
        },
      );

    case 'capacitor_lab':
      final areaM2 = p('areaCm2') * 1e-4;
      final dM = math.max(0.0005, p('gapMm') * 1e-3);
      final u = p('voltageV');
      final capPf = ((8.85e-12 * 2 * areaM2) / dM) * 1e12;
      final wUj = 0.5 * (capPf * 1e-12) * u * u * 1e6;
      return PhysicsSimulationOutputDart(
        simKind: simKind,
        timeSeconds: t,
        readouts: [
          _ro('C', 'Siğim (ε=2)', capPf, 'pF', 1, true),
          _ro('q', 'Zaryad', capPf * 1e-3 * u, 'nC', 2),
          _ro('W_e', 'Maydon energiyasi', wUj, 'μJ', 3, true),
        ],
        graph: _graph(
          'Kondensator energiyasi W(U) = ½CU²',
          'U (V)',
          'W (μJ)',
          10,
          200,
          _sample(10, 200, 25, (v) => 0.5 * (capPf * 1e-12) * v * v * 1e6),
          Offset(u, wUj),
          '${_fmt(wUj, 3)} μJ',
          yMinOverride: 0,
        ),
        statusText: 'C = εε₀S/d: siğim yuza S ga töğri, d ga teskari proporsional.',
        scene: {
          'areaCm2': p('areaCm2'),
          'gapMm': p('gapMm'),
          'U': u,
        },
      );

    case 'ohm_circuit_lab':
      final emf = p('emf');
      final rExt = math.max(0.5, p('R'));
      final rInt = math.max(0.1, p('r'));
      final cur = emf / (rExt + rInt);
      final u = cur * rExt;
      final pow = cur * cur * rExt;
      return PhysicsSimulationOutputDart(
        simKind: simKind,
        timeSeconds: t,
        readouts: [
          _ro('I', 'Tok kuçi', cur, 'A', 2, true),
          _ro('U', 'Taşqi kuçlaniş', u, 'V', 2, true),
          _ro('P', 'Foydali quvvat', pow, 'W', 2),
        ],
        graph: _graph(
          'Foydali quvvat P(R)',
          'R (Ω)',
          'P (W)',
          0.5,
          20,
          _sample(0.5, 20, 32, (res) {
            final i = emf / (res + rInt);
            return i * i * res;
          }),
          Offset(rExt, pow),
          'P = ${_fmt(pow, 2)} W',
          yMinOverride: 0,
        ),
        statusText: 'Töla zanjir uçun Om qonuni: I = ℰ / (R + r).',
        scene: {'I': cur, 'R': rExt, 'parallel': 0.0},
      );

    case 'series_parallel_circuits':
      final r1 = math.max(1.0, p('R1'));
      final r2 = math.max(1.0, p('R2'));
      final parallel = p('mode').round() == 1;
      final req = parallel ? (r1 * r2) / (r1 + r2) : r1 + r2;
      final cur = 12.0 / req;
      return PhysicsSimulationOutputDart(
        simKind: simKind,
        timeSeconds: t,
        readouts: [
          _ro('R_um', 'Umumiy qarşilik', req, 'Ω', 2, true),
          _ro('I_um', 'Umumiy tok (12V)', cur, 'A', 2, true),
          _ro('P_um', 'Umumiy quvvat', 12.0 * cur, 'W', 1),
        ],
        graph: _graph(
          parallel ? 'Parallel ulaş R_um(R₂)' : 'Ketma-ket ulaş R_um(R₂)',
          'R₂ (Ω)',
          'R_um (Ω)',
          2,
          20,
          _sample(2, 20, 25, (x) => parallel ? (r1 * x) / (r1 + x) : r1 + x),
          Offset(r2, req),
          '${_fmt(req, 2)} Ω',
          yMinOverride: 0,
        ),
        statusText: parallel
            ? 'Parallel ulaşda kuçlaniş bir xil, qarşilik kamayadi.'
            : 'Ketma-ket ulaşda tok kuçi bir xil, qarşiliklar qöşiladi.',
        scene: {'I': cur, 'parallel': parallel ? 1.0 : 0.0},
      );

    case 'magnetic_induction':
      final b = p('B');
      final turns = p('turns');
      final omega = p('omega');
      final emfMax = turns * b * 0.01 * omega;
      final period = (2 * math.pi) / math.max(omega, 0.5);
      final phase = t > 0 ? omega * t : math.pi / 2;
      final emfCur = emfMax * math.sin(phase);
      return PhysicsSimulationOutputDart(
        simKind: simKind,
        timeSeconds: t,
        readouts: [
          _ro('ℰ_max', 'Maksimal EYuK', emfMax, 'V', 2, true),
          _ro('ℰ(t)', 'Oniy EYuK', emfCur, 'V', 2),
          _ro('Φ_max', 'Maksimal oqim', b * 10, 'mWb', 2, true),
        ],
        graph: _graph(
          'Faradey induksiya EYuKi ℰ(t)',
          't (s)',
          'ℰ (V)',
          0,
          period,
          _sample(0, period, 32, (tau) => emfMax * math.sin(omega * tau)),
          Offset(t % period, emfCur),
          '${_fmt(emfCur, 1)} V',
        ),
        statusText: 'ℰ_i = −N · ΔΦ/Δt: magnit oqim özgarişi EYuK uyğotadi.',
        scene: {
          'B': b,
          'omega': omega,
          'emfCur': emfCur,
          'magnetPos': math.cos(phase),
        },
      );

    case 'harmonic_oscillator':
      final m = math.max(0.1, p('m'));
      final k = math.max(1.0, p('k'));
      final ampCm = p('ampCm');
      final omega = math.sqrt(k / m);
      final period = (2 * math.pi) / omega;
      final xCur = ampCm * math.cos(omega * t);
      return PhysicsSimulationOutputDart(
        simKind: simKind,
        timeSeconds: t,
        readouts: [
          _ro('T', 'Tebraniş davri', period, 's', 2, true),
          _ro('ω', 'Siklik çastota', omega, 'rad/s', 2),
          _ro('v_max', 'Maks. tezlik', omega * (ampCm / 100), 'm/s', 2, true),
        ],
        graph: _graph(
          'Garmonik tebraniş x(t) = A·cos(ωt)',
          't (s)',
          'x (sm)',
          0,
          period * 2,
          _sample(0, period * 2, 36, (tau) => ampCm * math.cos(omega * tau)),
          Offset(t % (period * 2), xCur),
          '${_fmt(xCur, 1)} sm',
        ),
        statusText: 'T = 2π√(m/k) tebraniş amplitudasiga boğliq emas.',
        scene: {'xCurCm': xCur, 'ampCm': ampCm},
      );

    case 'resonance_damping':
      final w0 = p('omega0');
      final w = p('omega');
      final beta = math.max(0.1, p('beta'));
      double ampFn(double freq) =>
          10 /
          math.sqrt(
            math.pow(w0 * w0 - freq * freq, 2) + 4 * beta * beta * freq * freq,
          );
      final ampCur = ampFn(w);
      final wRes = w0 * w0 > 2 * beta * beta
          ? math.max(0.5, math.sqrt(w0 * w0 - 2 * beta * beta))
          : 0.5;
      final ampPeak = ampFn(wRes);
      return PhysicsSimulationOutputDart(
        simKind: simKind,
        timeSeconds: t,
        readouts: [
          _ro('A(ω)', 'Joriy amplituda', ampCur, 'sm', 2, true),
          _ro('A_rez', 'Rezonans çöqqisi A_max', ampPeak, 'sm', 2, true),
          _ro('ω/ω₀', 'Çastota nisbati', w / w0, '', 2),
        ],
        graph: _graph(
          'Rezonans egri çiziği A(ω)',
          'ω (rad/s)',
          'A (sm)',
          0.5,
          12,
          _sample(0.5, 12, 40, ampFn),
          Offset(w, ampCur),
          'A = ${_fmt(ampCur, 2)} sm',
          yMinOverride: 0,
        ),
        statusText: (w - wRes).abs() <= 0.5
            ? 'Rezonans holati: amplituda maksimal çöqqiga yaqinlaşdi!'
            : 'Majburlovçi çastotani rezonans çastotasiga yaqinlaştirib kuzating.',
        scene: {'ampCur': ampCur, 'phase': w * t},
      );

    case 'wave_propagation':
      final f = math.max(0.1, p('freq'));
      final v = p('speed');
      final amp = p('ampCm');
      final lambda = v / f;
      final kWave = (2 * math.pi) / lambda;
      final xProbe = lambda * 0.5;
      final yProbe = amp * math.sin(2 * math.pi * f * t - kWave * xProbe);
      return PhysicsSimulationOutputDart(
        simKind: simKind,
        timeSeconds: t,
        readouts: [
          _ro('λ', 'Tölqin uzunligi', lambda, 'm', 2, true),
          _ro('T', 'Davr', 1 / f, 's', 2),
          _ro('v', 'Tezlik', v, 'm/s', 1, true),
        ],
        graph: _graph(
          'Tölqin profili y(x)',
          'x (m)',
          'y (sm)',
          0,
          lambda * 2,
          _sample(0, lambda * 2, 40, (x) => amp * math.sin(2 * math.pi * f * t - kWave * x)),
          Offset(xProbe, yProbe),
          'λ = ${_fmt(lambda, 2)} m',
        ),
        statusText: 'λ = v / f: tölqin moddani köçirmasdan energiya taşiydi.',
        scene: {'lambda': lambda, 'ampCm': amp, 'phase': 2 * math.pi * f * t},
      );

    case 'lc_electromagnetic_wave':
      final l = p('indMh') * 1e-3;
      final c = p('capUf') * 1e-6;
      final um = p('umV');
      final periodMs = 2 * math.pi * math.sqrt(l * c) * 1000;
      final freqHz = 1000 / periodMs;
      final iMax = um * math.sqrt(c / l);
      final tMs = (t * 10) % (periodMs * 2);
      final uCur = um * math.cos((2 * math.pi / periodMs) * tMs);
      return PhysicsSimulationOutputDart(
        simKind: simKind,
        timeSeconds: t,
        readouts: [
          _ro('T', 'Tomson davri', periodMs, 'ms', 2, true),
          _ro('f', 'Chastota', freqHz, 'Hz', 1, true),
          _ro('I_m', 'Maksimal tok', iMax, 'A', 2),
        ],
        graph: _graph(
          'LC kontur kuçlanişi u(t)',
          't (ms)',
          'u (V)',
          0,
          periodMs * 2,
          _sample(0, periodMs * 2, 36, (ms) => um * math.cos((2 * math.pi / periodMs) * ms)),
          Offset(tMs, uCur),
          '${_fmt(uCur, 1)} V',
        ),
        statusText: 'Tomson formulasi: T = 2π√(LC).',
        scene: {'uCur': uCur, 'um': math.max(1.0, um), 'iMax': iMax},
      );

    case 'snell_refraction':
      final alpha = p('alpha');
      final n1 = math.max(1.0, p('n1'));
      final n2 = math.max(1.0, p('n2'));
      final sg = (n1 / n2) * math.sin(alpha * math.pi / 180);
      final tir = sg > 1;
      final gamma = tir ? 90.0 : math.asin(sg.clamp(-1.0, 1.0)) * 180 / math.pi;
      final crit = n1 > n2 ? math.asin(n2 / n1) * 180 / math.pi : 90.0;
      return PhysicsSimulationOutputDart(
        simKind: simKind,
        timeSeconds: t,
        readouts: [
          _ro('γ', tir ? 'TIR (90°)' : 'Siniş burçagi', gamma, '°', 1, true),
          _ro('α_cheg', 'Çegaraviy burçak', crit, '°', 1, true),
          _ro('α', 'Tuşiş burçagi', alpha, '°', 1),
        ],
        graph: _graph(
          'Snell siniş qonuni γ(α)',
          'α (°)',
          'γ (°)',
          0,
          85,
          _sample(0, 85, 32, (deg) {
            final s = (n1 / n2) * math.sin(deg * math.pi / 180);
            return s > 1 ? 90 : math.asin(s) * 180 / math.pi;
          }),
          Offset(alpha, gamma),
          tir ? 'TIR!' : '${_fmt(gamma, 1)}°',
          yMinOverride: 0,
          yMaxOverride: 95,
        ),
        statusText: tir
            ? 'Töla içki qaytiş (α > α_çeg): nur ikkinçi muhitga ötmaydi!'
            : 'n₁·sin α = n₂·sin γ qonuni bajarilmoqda.',
        scene: {
          'alpha': alpha,
          'gamma': gamma,
          'tir': tir ? 1.0 : 0.0,
        },
      );

    case 'thin_lens_optics':
      final rawF = p('focalCm');
      final isPlate = rawF.abs() < 0.5;
      final fLen = isPlate ? 0.0 : rawF;
      final d = math.max(4.0, p('objDistCm'));
      final optPower = isPlate ? 0.0 : 100 / fLen;
      final atFocus = !isPlate && (d - fLen).abs() < 0.5;
      final fImg = isPlate ? -d : (atFocus ? 999.0 : (d * fLen) / (d - fLen));
      final mag = isPlate ? 1.0 : (atFocus ? 99.0 : (fImg / d).abs());
      return PhysicsSimulationOutputDart(
        simKind: simKind,
        timeSeconds: t,
        readouts: [
          _ro('D', 'Optik kuç', optPower, 'dptr', 2, true),
          _ro('f', 'Tasvir masofasi', fImg, 'sm', 1, true),
          _ro('Γ', 'Kattalaştiriş', mag, 'marta', 2),
        ],
        graph: _graph(
          'Yupqa linza |f(d)|',
          'd (sm)',
          '|f| (sm)',
          6,
          60,
          _sample(6, 60, 36, (dist) {
            if (isPlate) return math.min(120.0, dist);
            if ((dist - fLen).abs() < 0.5) return 120;
            return math.min(120.0, ((dist * fLen) / (dist - fLen)).abs());
          }),
          Offset(d, math.min(120.0, fImg.abs())),
          'f = ${_fmt(fImg, 1)} sm',
          yMinOverride: 0,
          yMaxOverride: 125,
        ),
        statusText: isPlate
            ? 'D = 0 dptr (F → ∞): yassi parallel şişa plastinka (Γ = 1,00).'
            : atFocus
            ? 'd = F: nurlar parallel çiqadi, tasvir çeksizlikda.'
            : fImg > 0
            ? 'Haqiqiy va teskari tasvir hosil böldi.'
            : 'Mavhum va töğri tasvir hosil böldi.',
        scene: {
          'F': fLen,
          'd': d,
          'h': p('objHeightCm'),
          'f': fImg,
          'mag': mag,
          'isPlate': isPlate ? 1.0 : 0.0,
          'atFocus': atFocus ? 1.0 : 0.0,
          'isReal': (!isPlate && !atFocus && fImg > 0) ? 1.0 : 0.0,
        },
      );

    case 'double_slit_interference':
      final lam = p('lambdaNm');
      final dMm = math.max(0.05, p('slitMm'));
      final lM = p('screenM');
      final dy = (lam * lM * 1e-3) / dMm;
      return PhysicsSimulationOutputDart(
        simKind: simKind,
        timeSeconds: t,
        readouts: [
          _ro('Δy', 'Yöl kengligi', dy, 'mm', 2, true),
          _ro('y₂', '2-maksimum', 2 * dy, 'mm', 2, true),
          _ro('λ', 'Tölqin uzunligi', lam, 'nm', 0),
        ],
        graph: _graph(
          'Interferensiya intensivligi I(y)/I_max',
          'y (mm)',
          'I/I_max',
          -6,
          6,
          _sample(-6, 6, 48, (y) {
            final c = math.cos((math.pi * y) / math.max(dy, 0.2));
            return c * c;
          }),
          Offset(dy, 1),
          'Δy = ${_fmt(dy, 2)} mm',
          yMinOverride: 0,
          yMaxOverride: 1.1,
        ),
        statusText: 'Yung formulasi: Δy = λ·L / d.',
        scene: {'lambdaNm': lam, 'fringeMm': dy},
      );

    case 'polarization_malus':
      final theta = p('theta');
      final i0 = p('I0');
      final c = math.cos(theta * math.pi / 180);
      final cos2 = c * c;
      final inten = i0 * cos2;
      return PhysicsSimulationOutputDart(
        simKind: simKind,
        timeSeconds: t,
        readouts: [
          _ro('I', 'Ötgan intensivlik', inten, 'W/m²', 2, true),
          _ro('cos²θ', 'Ötkaziş uluşi', cos2 * 100, '%', 1, true),
        ],
        graph: _graph(
          'Malyus qonuni I(θ) = I₀·cos²θ',
          'θ (°)',
          'I (W/m²)',
          0,
          180,
          _sample(0, 180, 36, (d) {
            final cs = math.cos(d * math.pi / 180);
            return i0 * cs * cs;
          }),
          Offset(theta, inten),
          '${_fmt(inten, 1)} W/m²',
          yMinOverride: 0,
        ),
        statusText: theta == 90
            ? 'θ = 90°: analizator nurni töliq tösdi (I = 0)!'
            : 'Qutblaniş yoruğlikning köndalang tölqin ekanini tasdiqlaydi.',
        scene: {'theta': theta, 'cos2': cos2},
      );

    case 'relativistic_kinematics':
      final beta = p('beta').clamp(0.0, 0.99);
      final dt0 = p('dt0');
      final l0 = p('l0');
      final gamma = 1 / math.sqrt(1 - beta * beta);
      return PhysicsSimulationOutputDart(
        simKind: simKind,
        timeSeconds: t,
        readouts: [
          _ro('γ', 'Lorens faktori', gamma, '', 3, true),
          _ro('Δt', 'Kuzatilgan vaqt', gamma * dt0, 's', 2, true),
          _ro('l', 'Qisqargan uzunlik', l0 / gamma, 'm', 2, true),
        ],
        graph: _graph(
          'Lorens faktori γ(v/c)',
          'β = v/c',
          'γ',
          0,
          0.98,
          _sample(0, 0.98, 36, (b) => 1 / math.sqrt(1 - b * b)),
          Offset(beta, gamma),
          'γ = ${_fmt(gamma, 2)}',
          yMinOverride: 1,
        ),
        statusText:
            'Δt = γ·Δt₀ va l = l₀/γ: yoruğlik tezligiga yaqinlaşganda effekt kuçayadi.',
        scene: {'gamma': gamma, 'beta': beta},
      );

    case 'relativistic_energy':
      final beta = p('beta').clamp(0.0, 0.99);
      final e0 = p('E0');
      final gamma = 1 / math.sqrt(1 - beta * beta);
      final ek = (gamma - 1) * e0;
      return PhysicsSimulationOutputDart(
        simKind: simKind,
        timeSeconds: t,
        readouts: [
          _ro('E', 'Töla energiya', gamma * e0, 'MeV', 2, true),
          _ro('E_k', 'Relyativistik E_k', ek, 'MeV', 2, true),
          _ro('E_k,kl', 'Klassik ½mv²', 0.5 * e0 * beta * beta, 'MeV', 2),
        ],
        graph: _graph(
          'Relyativistik E_k(v/c)',
          'β = v/c',
          'E_k (MeV)',
          0,
          0.98,
          _sample(0, 0.98, 36, (b) => (1 / math.sqrt(1 - b * b) - 1) * e0),
          Offset(math.min(beta, 0.98), ek),
          '${_fmt(ek, 2)} MeV',
          yMinOverride: 0,
          secondaryPoints: _sample(0, 0.98, 36, (b) => 0.5 * e0 * b * b),
          secondaryLabel: 'Klassik',
        ),
        statusText: 'E = γmc², E_k = (γ − 1)mc².',
        scene: {'gamma': gamma, 'beta': beta},
      );

    case 'photoelectric_effect':
      final lam = p('lambda');
      final wFn = p('workFn');
      final inten = p('intensity');
      final ePh = 1240 / lam;
      final emitted = ePh > wFn;
      final ekMax = emitted ? ePh - wFn : 0.0;
      return PhysicsSimulationOutputDart(
        simKind: simKind,
        timeSeconds: t,
        readouts: [
          _ro('E_γ', 'Foton energiyasi', ePh, 'eV', 2, true),
          _ro('E_k,max', 'Fotoelektron E_k', ekMax, 'eV', 2, true),
          _ro('I_töy', 'Fototok', emitted ? (inten / 100) * 4.5 : 0, 'mA', 2),
        ],
        graph: _graph(
          'Eynşteyn fotoeffekt tenglamasi E_k,max(λ)',
          'λ (nm)',
          'E_k,max (eV)',
          200,
          700,
          _sample(200, 700, 35, (nm) => math.max(0.0, 1240 / nm - wFn)),
          Offset(lam, ekMax),
          '${_fmt(ekMax, 2)} eV',
          yMinOverride: 0,
        ),
        statusText: emitted
            ? 'E_γ > A_çiq: fotoelektronlar uçib çiqmoqda!'
            : 'λ > λ_qizil: intensivlik oşirilsa ham fotoeffekt yuz bermaydi.',
        scene: {'lambdaNm': lam, 'emitted': emitted ? 1.0 : 0.0},
      );

    case 'bohr_atom_levels':
      final nLow = p('nLow').round().clamp(1, 5);
      final nHigh = math.max(nLow + 1, p('nHigh').round().clamp(2, 6));
      final eLow = -13.6 / (nLow * nLow);
      final eHigh = -13.6 / (nHigh * nHigh);
      final dE = eHigh - eLow;
      return PhysicsSimulationOutputDart(
        simKind: simKind,
        timeSeconds: t,
        readouts: [
          _ro('ΔE', 'Kvant energiyasi', dE, 'eV', 2, true),
          _ro('λ', 'Tölqin uzunligi', 1240 / dE, 'nm', 1, true),
          _ro('E_n1', '$nLow-sath', eLow, 'eV', 2),
        ],
        graph: _graph(
          'Vodorod energetik sathlari E_n = −13.6/n²',
          'n',
          'E_n (eV)',
          1,
          8,
          List.generate(8, (i) {
            final n = (i + 1).toDouble();
            return Offset(n, -13.6 / (n * n));
          }),
          Offset(nHigh.toDouble(), eHigh),
          'n=$nHigh',
          yMinOverride: -14.2,
          yMaxOverride: 0,
        ),
        statusText:
            'n=$nHigh ↔ n=$nLow ötişda ΔE = ${_fmt(dE, 2)} eV foton iştirok etadi.',
        scene: {
          'nLow': nLow.toDouble(),
          'nHigh': nHigh.toDouble(),
          'lambdaNm': 1240 / dE,
        },
      );

    case 'radioactive_decay':
      final n0 = p('N0');
      final t12 = math.max(0.5, p('halfLife'));
      final th = p('timeH');
      final rem = n0 * math.pow(2, -th / t12).toDouble();
      return PhysicsSimulationOutputDart(
        simKind: simKind,
        timeSeconds: t,
        readouts: [
          _ro('N(t)', 'Qolgan yadrolar', rem, 'ta', 1, true),
          _ro('ΔN', 'Yemirilgan yadrolar', n0 - rem, 'ta', 1, true),
          _ro('t/T_½', 'Yarim davrlar', th / t12, 'ta', 2),
        ],
        graph: _graph(
          'Radioaktiv yemiriliş N(t) = N₀·2^(−t/T_½)',
          't (soat)',
          'N(t)',
          0,
          60,
          _sample(0, 60, 36, (hr) => n0 * math.pow(2, -hr / t12).toDouble()),
          Offset(th, rem),
          'N = ${_fmt(rem, 0)}',
          yMinOverride: 0,
          yMaxOverride: n0 * 1.05,
        ),
        statusText:
            '${_fmt(th / t12, 1)} yarim davrdan söng yadrolarning ${_fmt((rem / n0) * 100, 1)}% qismi qoldi.',
        scene: {'pct': (rem / math.max(1.0, n0)) * 100},
      );

    case 'math_trig_toolkit':
      final c = math.max(1.0, p('hypotenuse'));
      final alpha = p('alpha').clamp(5.0, 85.0);
      final expN = p('expN').roundToDouble();
      final rad = alpha * math.pi / 180;
      final oppA = c * math.sin(rad);
      final adjB = c * math.cos(rad);
      final tanA = math.tan(rad);
      final sciVal = c * math.pow(10.0, expN).toDouble();
      return PhysicsSimulationOutputDart(
        simKind: simKind,
        timeSeconds: t,
        readouts: [
          _ro('a', 'Qarşi katet (c·sinα)', oppA, 'N', 2, true),
          _ro('b', 'Yopişgan katet (c·cosα)', adjB, 'N', 2, true),
          _ro('tg α', 'Nisbat a/b', tanA, '', 3),
          _ro('c·10ⁿ', 'Ilmiy daraja', sciVal, 'N', 2),
        ],
        graph: _graph(
          'Trigonometrik proyeksiyalar c·sinα va c·cosα',
          'α (°)',
          'Kuç (N)',
          0,
          90,
          _sample(0, 90, 36, (deg) => c * math.sin(deg * math.pi / 180)),
          Offset(alpha, oppA),
          'a = ${_fmt(oppA, 2)} N',
          yMinOverride: 0,
          yMaxOverride: c * 1.08,
          secondaryPoints: _sample(
            0,
            90,
            36,
            (deg) => c * math.cos(deg * math.pi / 180),
          ),
          secondaryLabel: 'c·cosα',
        ),
        statusText:
            'Pifagor tekşiruvi: a² + b² = ${_fmt(c * c, 1)} = c²; sin²α + cos²α = 1.',
        scene: {'c': c, 'alpha': alpha, 'oppA': oppA, 'adjB': adjB},
      );

    case 'rotational_statics':
      final m1 = math.max(0.5, p('m1'));
      final d1 = math.max(0.1, p('d1'));
      final d2 = math.max(0.1, p('d2'));
      const m2 = 4.0;
      final f1 = m1 * 10;
      const f2 = m2 * 10;
      final mom1 = f1 * d1;
      final mom2 = f2 * d2;
      final netM = mom1 - mom2;
      final d2Eq = mom1 / f2;
      final balanced = netM.abs() < 0.25;
      return PhysicsSimulationOutputDart(
        simKind: simKind,
        timeSeconds: t,
        readouts: [
          _ro('M₁', 'Çap moment (F₁d₁)', mom1, 'N·m', 1, true),
          _ro('M₂', 'Öng moment (F₂d₂)', mom2, 'N·m', 1, true),
          _ro('d₂_muv', 'Muvozanat yelkasi', d2Eq, 'm', 2, true),
          _ro('N_tay', 'Tayanç reaksiyasi', f1 + f2, 'N', 0),
        ],
        graph: _graph(
          'Momentlar muvozanati M₂(d₂) va M₁',
          'd₂ (m)',
          'M (N·m)',
          0.2,
          2.4,
          _sample(0.2, 2.4, 24, (arm) => f2 * arm),
          Offset(d2, mom2),
          balanced ? 'Muvozanat!' : 'M₂ = ${_fmt(mom2, 1)} N·m',
          yMinOverride: 0,
          secondaryPoints: _sample(0.2, 2.4, 12, (_) => mom1),
          secondaryLabel: 'M₁',
        ),
        statusText: balanced
            ? 'Riçag statik muvozanatda: M₁ = M₂ = ${_fmt(mom1, 1)} N·m!'
            : 'Muvozanat uçun öng yelkani d₂ = ${_fmt(d2Eq, 2)} m ga keltiring.',
        scene: {
          'd1': d1,
          'd2': d2,
          'tilt': (-netM * 0.45).clamp(-18.0, 18.0),
          'balanced': balanced ? 1.0 : 0.0,
        },
      );

    case 'universal_gravitation':
      final hKm = math.max(0.0, p('altKm'));
      final mSat = math.max(10.0, p('satMassKg'));
      final ratio = math.max(0.25, p('planetMassRatio'));
      const rPlanetKm = 6400.0;
      final rKm = rPlanetKm + hKm;
      final g0 = 10.0 * ratio;
      final gH = g0 * math.pow(rPlanetKm / rKm, 2).toDouble();
      final rM = rKm * 1000;
      final vOrb = math.sqrt(gH * rM) / 1000;
      final periodMin = (2 * math.pi * rM) / (vOrb * 1000 * 60);
      return PhysicsSimulationOutputDart(
        simKind: simKind,
        timeSeconds: t,
        readouts: [
          _ro('g(h)', 'Gravitatsion tezlaniş', gH, 'm/s²', 2, true),
          _ro('v_orb', 'Orbital tezlik', vOrb, 'km/s', 2, true),
          _ro('T', 'Aylaniş davri', periodMin, 'min', 1, true),
          _ro('F_g', 'Tortişiş kuçi', mSat * gH, 'N', 0),
        ],
        graph: _graph(
          'Balandlik böyiça g(h) = g₀·(R/(R+h))²',
          'h (km)',
          'g (m/s²)',
          0,
          12800,
          _sample(
            0,
            12800,
            32,
            (alt) => g0 * math.pow(rPlanetKm / (rPlanetKm + alt), 2).toDouble(),
          ),
          Offset(hKm, gH),
          'g = ${_fmt(gH, 2)} m/s²',
          yMinOverride: 0,
        ),
        statusText:
            'r = R + h = ${_fmt(rKm, 0)} km: orbital tezlik v = ${_fmt(vOrb, 2)} km/s.',
        scene: {'rKm': rKm, 'ang': (t * 0.9) % (2 * math.pi)},
      );

    case 'humidity_surface_tension':
      final sigmaMn = math.max(10.0, p('sigmaMn'));
      final rMm = math.max(0.1, p('radiusMm'));
      final phi = p('humidityPct').clamp(0.0, 100.0);
      final sigma = sigmaMn * 1e-3;
      final rM = rMm * 1e-3;
      final hMm = ((2 * sigma) / (1000 * 10 * rM)) * 1000;
      final laplacePa = (2 * sigma) / rM;
      final pVapor = (phi / 100) * 2.33;
      return PhysicsSimulationOutputDart(
        simKind: simKind,
        timeSeconds: t,
        readouts: [
          _ro('h', 'Kapillyar kötariliş', hMm, 'mm', 2, true),
          _ro('Δp', 'Laplas bosimi (2σ/r)', laplacePa, 'Pa', 1, true),
          _ro('p_buğ', 'Buğ bosimi (20°C)', pVapor, 'kPa', 2, true),
        ],
        graph: _graph(
          'Jurin qonuni: h(r) = 2σ / (ρgr)',
          'r (mm)',
          'h (mm)',
          0.2,
          2.0,
          _sample(
            0.2,
            2.0,
            32,
            (rad) => ((2 * sigma) / (10000 * (rad * 1e-3))) * 1000,
          ),
          Offset(rMm, hMm),
          'h = ${_fmt(hMm, 1)} mm',
          yMinOverride: 0,
        ),
        statusText: phi >= 100
            ? 'φ = 100% (şudring nuqtasi): buğ töyingan holatga yetdi!'
            : 'Kapillyarda suyuqlik h = ${_fmt(hMm, 1)} mm balandlikka kötarildi.',
        scene: {'hMm': hMm, 'rMm': rMm, 'phi': phi},
      );

    case 'solids_elasticity_young':
      final fKn = math.max(0.5, p('forceKn'));
      final sMm2 = math.max(5.0, p('areaMm2'));
      final eGpa = math.max(20.0, p('youngGpa'));
      const l0M = 2.0;
      final forceN = fKn * 1e3;
      final areaM2 = sMm2 * 1e-6;
      final stressMpa = forceN / areaM2 / 1e6;
      final strain = (stressMpa * 1e6) / (eGpa * 1e9);
      final deltaLMm = strain * l0M * 1000;
      final epJ = 0.5 * forceN * (strain * l0M);
      return PhysicsSimulationOutputDart(
        simKind: simKind,
        timeSeconds: t,
        readouts: [
          _ro('σ', 'Mexanik kuçlaniş', stressMpa, 'MPa', 1, true),
          _ro('Δl', 'Absolyut uzayiş', deltaLMm, 'mm', 2, true),
          _ro('ε', 'Nisbiy uzayiş', strain * 100, '%', 3),
          _ro('E_p', 'Elastik energiya', epJ, 'J', 2),
        ],
        graph: _graph(
          'Guk qonuni diagrammasi σ(F) = F / S',
          'F (kN)',
          'σ (MPa)',
          0,
          40,
          _sample(0, 40, 25, (kn) => (kn * 1e3) / areaM2 / 1e6),
          Offset(fKn, stressMpa),
          'σ = ${_fmt(stressMpa, 0)} MPa',
          yMinOverride: 0,
        ),
        statusText:
            'Elastik deformatsiya: σ = E·ε = ${_fmt(stressMpa, 1)} MPa, Δl = ${_fmt(deltaLMm, 2)} mm.',
        scene: {'sMm2': sMm2, 'deltaLMm': deltaLMm, 'stressMpa': stressMpa},
      );

    case 'kirchhoff_networks':
      final e1 = p('E1');
      final e2 = p('E2');
      final r3 = math.max(1.0, p('R3'));
      const r1 = 4.0;
      const r2 = 6.0;
      final uAb = (e1 / r1 + e2 / r2) / (1 / r1 + 1 / r2 + 1 / r3);
      final i1 = (e1 - uAb) / r1;
      final i2 = (e2 - uAb) / r2;
      final i3 = uAb / r3;
      return PhysicsSimulationOutputDart(
        simKind: simKind,
        timeSeconds: t,
        readouts: [
          _ro('I₁', '1-şoxobça toki', i1, 'A', 2, true),
          _ro('I₂', '2-şoxobça toki', i2, 'A', 2, true),
          _ro('I₃', 'Tugun toki (I₁+I₂)', i3, 'A', 2, true),
          _ro('U_AB', 'Tugun kuçlanişi', uAb, 'V', 2),
        ],
        graph: _graph(
          'Markaziy tarmoq toki I₃(R₃)',
          'R₃ (Ω)',
          'I (A)',
          2,
          20,
          _sample(2, 20, 28, (rc) {
            final u = (e1 / r1 + e2 / r2) / (1 / r1 + 1 / r2 + 1 / rc);
            return u / rc;
          }),
          Offset(r3, i3),
          'I₃ = ${_fmt(i3, 2)} A',
        ),
        statusText:
            'Kirxgof 1-qoidasi: I₁ (${_fmt(i1, 2)} A) + I₂ (${_fmt(i2, 2)} A) = I₃ (${_fmt(i3, 2)} A).',
        scene: {'i1': i1, 'i2': i2, 'i3': i3},
      );

    case 'current_in_media_electrolysis':
      final curI = math.max(0.1, p('currentA'));
      final tMin = math.max(1.0, p('timeMin'));
      final kMg = math.max(0.05, p('kMgPerC'));
      final charge = curI * tMin * 60;
      final massG = kMg * 1e-3 * charge;
      return PhysicsSimulationOutputDart(
        simKind: simKind,
        timeSeconds: t,
        readouts: [
          _ro('m', 'Ajralgan modda', massG, 'g', 3, true),
          _ro('q', 'Ötgan zaryad (I·t)', charge, 'C', 0, true),
          _ro('k', 'Elektrokimyoviy ekv.', kMg, 'mg/C', 2),
        ],
        graph: _graph(
          'Faradey qonuni: m(t) = k·I·t',
          't (min)',
          'm (g)',
          0,
          60,
          _sample(0, 60, 30, (mins) => kMg * 1e-3 * curI * mins * 60),
          Offset(tMin, massG),
          'm = ${_fmt(massG, 2)} g',
          yMinOverride: 0,
        ),
        statusText:
            'Katodda m = kIt = ${_fmt(massG, 3)} g sof metall ajralib qoplandi.',
        scene: {'massG': massG},
      );

    case 'ac_transformer_lab':
      final f = math.max(10.0, p('freqHz'));
      final lMh = math.max(5.0, p('indMh'));
      final ratio = math.max(0.1, p('turnsRatio'));
      const u1 = 100.0;
      const resR = 30.0;
      const capUf = 100.0;
      final u2 = u1 * ratio;
      final w = 2 * math.pi * f;
      final xL = w * (lMh * 1e-3);
      final xC = 1 / (w * (capUf * 1e-6));
      final zImp = math.sqrt(resR * resR + (xL - xC) * (xL - xC));
      final i2 = u2 / zImp;
      final cosPhi = resR / zImp;
      final powerW = i2 * i2 * resR;
      return PhysicsSimulationOutputDart(
        simKind: simKind,
        timeSeconds: t,
        readouts: [
          _ro('U₂', '2-çulğam kuçlanişi', u2, 'V', 1, true),
          _ro('Z', 'Töla impedans', zImp, 'Ω', 2, true),
          _ro('I₂', 'Effektiv tok', i2, 'A', 2, true),
          _ro('cos φ', 'Quvvat koeff.', cosPhi, '', 2),
          _ro('P', 'Faol quvvat', powerW, 'W', 1),
        ],
        graph: _graph(
          'Özgaruvçan tok rezonans egri çiziği I₂(f)',
          'f (Hz)',
          'I₂ (A)',
          20,
          150,
          _sample(20, 150, 48, (hz) {
            final om = 2 * math.pi * hz;
            final xl = om * (lMh * 1e-3);
            final xc = 1 / (om * (capUf * 1e-6));
            return u2 / math.sqrt(resR * resR + (xl - xc) * (xl - xc));
          }),
          Offset(f, i2),
          'I₂ = ${_fmt(i2, 2)} A',
          yMinOverride: 0,
        ),
        statusText:
            'U₂ = ${_fmt(u2, 0)} V, X_L = ${_fmt(xL, 1)} Ω, X_C = ${_fmt(xC, 1)} Ω, Z = ${_fmt(zImp, 1)} Ω.',
        scene: {'ratio': ratio, 'i2': i2},
      );

    case 'spherical_mirror_lab':
      final rawR = p('radiusCm');
      final isPlane = rawR.abs() < 1.0;
      final foc = isPlane ? 0.0 : rawR / 2;
      final d = math.max(4.0, p('objDistCm'));
      final h = p('objHeightCm');
      final atFocus = !isPlane && (d - foc).abs() < 0.5;
      final fImg = isPlane ? -d : atFocus ? 999.0 : (d * foc) / (d - foc);
      final mag = isPlane ? 1.0 : atFocus ? 99.0 : (fImg / d).abs();
      final imgH = math.min(99.0, mag * h);
      return PhysicsSimulationOutputDart(
        simKind: simKind,
        timeSeconds: t,
        readouts: [
          _ro('F', 'Közgu fokusi (R/2)', foc, 'sm', 1, true),
          _ro('f', 'Tasvir masofasi', fImg, 'sm', 1, true),
          _ro('Γ', 'Kattalaştiriş', mag, 'marta', 2),
          _ro('H', 'Tasvir balandligi', imgH, 'sm', 1),
        ],
        graph: _graph(
          'Sferik közgu tasvir masofasi |f(d)|',
          'd (sm)',
          '|f| (sm)',
          6,
          60,
          _sample(6, 60, 40, (dist) {
            if (isPlane) return math.min(120.0, dist);
            if ((dist - foc).abs() < 0.5) return 120.0;
            return math.min(120.0, ((dist * foc) / (dist - foc)).abs());
          }),
          Offset(d, math.min(120.0, fImg.abs())),
          'f = ${_fmt(fImg, 1)} sm',
          yMinOverride: 0,
          yMaxOverride: 125,
        ),
        statusText: isPlane
            ? 'Yassi közgu: közgu ortida simmetrik mavhum tasvir (Γ = 1).'
            : atFocus
            ? 'd = F = R/2: botiq közgudan qaytgan nurlar parallel dasta bölib ketadi!'
            : fImg > 0
            ? 'Botiq közgu oldida haqiqiy, teskari tasvir hosil böldi.'
            : 'Közgu ortida mavhum, töğri tasvir hosil böldi.',
        scene: {
          'R': rawR,
          'F': foc,
          'd': d,
          'h': h,
          'f': fImg,
          'mag': mag,
          'isPlane': isPlane ? 1.0 : 0.0,
          'atFocus': atFocus ? 1.0 : 0.0,
          'isReal': (!isPlane && !atFocus && fImg > 0) ? 1.0 : 0.0,
        },
      );

    case 'nuclear_fission_fusion':
      final rodPct = p('rodPct').clamp(0.0, 100.0);
      final massG = math.max(0.1, p('fuelMassG'));
      final gen = math.max(1, p('generations').round());
      final kFactor = double.parse((1.3 - 0.6 * (rodPct / 100)).toStringAsFixed(3));
      final nGen = 100.0 * math.pow(kFactor, gen).toDouble();
      final energyGj = (massG / 235) * 6e23 * 3.2e-11 * 1e-9;
      return PhysicsSimulationOutputDart(
        simKind: simKind,
        timeSeconds: t,
        readouts: [
          _ro('k', 'Köpayiş koeffitsiyenti', kFactor, '', 2, true),
          _ro('N_n', '$gen-avlod neytronlari', nGen, 'ta', 0, true),
          _ro('E_töl', 'Böliniş energiyasi', energyGj, 'GJ', 1, true),
          _ro('m_köm', 'Kömir ekvivalenti', energyGj / 30, 't', 1),
        ],
        graph: _graph(
          'Zanjir reaksiyasi N(n) = N₀ · kⁿ',
          'Avlod n',
          'N(n)',
          0,
          10,
          _sample(0, 10, 20, (gIdx) => 100.0 * math.pow(kFactor, gIdx).toDouble()),
          Offset(gen.toDouble(), nGen),
          'k=${_fmt(kFactor, 2)}',
          yMinOverride: 0,
        ),
        statusText: (kFactor - 1.0).abs() < 0.015
            ? 'k = 1,00: boşqariladigan statsionar yadro reaktori rejimi!'
            : kFactor > 1.0
            ? 'k > 1: superkritik köçkisimon zanjir reaksiyasi!'
            : 'k < 1: subkritik sönuvçi rejim (sterjenlar neytronlarni yutmoqda).',
        scene: {'rodPct': rodPct, 'kFactor': kFactor},
      );

    case 'measurement_si':
    default:
      final lenM = p('lengthCm') / 100;
      final timeS = p('timeMin') * 60;
      final massKg = p('massG') / 1000;
      final speed = lenM / math.max(timeS, 1);
      return PhysicsSimulationOutputDart(
        simKind: simKind,
        timeSeconds: t,
        readouts: [
          _ro('L_SI', 'Uzunlik (SI)', lenM, 'm', 2, true),
          _ro('t_SI', 'Vaqt (SI)', timeS, 's', 0),
          _ro('m_SI', 'Massa (SI)', massKg, 'kg', 2, true),
          _ro('v', 'Tezlik', speed, 'm/s', 4),
        ],
        graph: _graph(
          'SI ötkaziş grafigi L(m) = 0,01·L(sm)',
          'L (sm)',
          'L (m)',
          0,
          250,
          _sample(0, 250, 20, (cm) => cm / 100),
          Offset(p('lengthCm'), lenM),
          '${_fmt(lenM, 2)} m',
        ),
        statusText:
            'SI: ${_fmt(lenM, 2)} m · ${_fmt(timeS, 0)} s · ${_fmt(massKg, 2)} kg',
        scene: {'ratio': (p('lengthCm') / 250).clamp(0.05, 1.0), 'absErr': 0.0},
      );
  }
}

class _PhysicsGraphPainter extends CustomPainter {
  final PhysicsGraphModelDart graph;
  final Color primaryColor;
  final Color secondaryColor;
  final Color gridColor;
  final Color axisColor;

  const _PhysicsGraphPainter({
    required this.graph,
    required this.primaryColor,
    required this.secondaryColor,
    required this.gridColor,
    required this.axisColor,
  });

  @override
  void paint(Canvas canvas, Size size) {
    const padLeft = 14.0;
    const padRight = 14.0;
    const padTop = 14.0;
    const padBottom = 14.0;
    final plotW = math.max(10.0, size.width - padLeft - padRight);
    final plotH = math.max(10.0, size.height - padTop - padBottom);

    Offset mapPt(Offset pt) {
      final nx = ((pt.dx - graph.xMin) / (graph.xMax - graph.xMin)).clamp(0.0, 1.0);
      final ny = ((pt.dy - graph.yMin) / (graph.yMax - graph.yMin)).clamp(0.0, 1.0);
      return Offset(padLeft + nx * plotW, padTop + (1 - ny) * plotH);
    }

    final gridPaint = Paint()
      ..color = gridColor
      ..strokeWidth = 1;

    for (var i = 0; i <= 4; i++) {
      final y = padTop + (plotH * i) / 4;
      canvas.drawLine(Offset(padLeft, y), Offset(padLeft + plotW, y), gridPaint);
      final x = padLeft + (plotW * i) / 4;
      canvas.drawLine(Offset(x, padTop), Offset(x, padTop + plotH), gridPaint);
    }

    final borderPaint = Paint()
      ..color = axisColor
      ..style = PaintingStyle.stroke
      ..strokeWidth = 1.2;
    canvas.drawRRect(
      RRect.fromRectAndRadius(
        Rect.fromLTWH(padLeft, padTop, plotW, plotH),
        const Radius.circular(8),
      ),
      borderPaint,
    );

    void drawSeries(List<Offset> pts, Color color, double width) {
      if (pts.length < 2) return;
      final path = Path();
      final first = mapPt(pts.first);
      path.moveTo(first.dx, first.dy);
      for (var i = 1; i < pts.length; i++) {
        final mapped = mapPt(pts[i]);
        path.lineTo(mapped.dx, mapped.dy);
      }
      final paint = Paint()
        ..color = color
        ..style = PaintingStyle.stroke
        ..strokeWidth = width
        ..strokeCap = StrokeCap.round
        ..strokeJoin = StrokeJoin.round;
      canvas.drawPath(path, paint);
    }

    if (graph.secondaryPoints != null) {
      drawSeries(graph.secondaryPoints!, secondaryColor, 2.0);
    }
    drawSeries(graph.points, primaryColor, 2.8);

    final active = mapPt(graph.activePoint);
    canvas.drawCircle(
      active,
      7,
      Paint()..color = primaryColor.withValues(alpha: 0.2),
    );
    canvas.drawCircle(active, 4.5, Paint()..color = primaryColor);
  }

  @override
  bool shouldRepaint(covariant _PhysicsGraphPainter oldDelegate) =>
      oldDelegate.graph != graph || oldDelegate.primaryColor != primaryColor;
}

class _PhysicsApparatusPainter extends CustomPainter {
  final PhysicsSimulationOutputDart output;

  const _PhysicsApparatusPainter({required this.output});

  void _drawArrow(
    Canvas canvas,
    Offset from,
    Offset to,
    Color color, [
    double stroke = 2.4,
  ]) {
    final paint = Paint()
      ..color = color
      ..strokeWidth = stroke
      ..strokeCap = StrokeCap.round;
    canvas.drawLine(from, to, paint);
    final delta = to - from;
    if (delta.distance < 4) return;
    final angle = math.atan2(delta.dy, delta.dx);
    const head = 6.5;
    final p1 = Offset(
      to.dx - head * math.cos(angle - 0.48),
      to.dy - head * math.sin(angle - 0.48),
    );
    final p2 = Offset(
      to.dx - head * math.cos(angle + 0.48),
      to.dy - head * math.sin(angle + 0.48),
    );
    final path = Path()
      ..moveTo(to.dx, to.dy)
      ..lineTo(p1.dx, p1.dy)
      ..lineTo(p2.dx, p2.dy)
      ..close();
    canvas.drawPath(path, Paint()..color = color);
  }

  void _drawDashedLine(
    Canvas canvas,
    Offset from,
    Offset to,
    Color color, [
    double stroke = 1.4,
    double dash = 4.0,
    double gap = 3.5,
  ]) {
    final delta = to - from;
    final dist = delta.distance;
    if (dist < 1) return;
    final ux = delta.dx / dist;
    final uy = delta.dy / dist;
    final paint = Paint()
      ..color = color
      ..strokeWidth = stroke
      ..strokeCap = StrokeCap.round;
    var pos = 0.0;
    while (pos < dist) {
      final end = math.min(dist, pos + dash);
      canvas.drawLine(
        Offset(from.dx + ux * pos, from.dy + uy * pos),
        Offset(from.dx + ux * end, from.dy + uy * end),
        paint,
      );
      pos += dash + gap;
    }
  }

  Color _wavelengthColor(double nm) {
    if (nm < 380) return const Color(0xFFA855F7);
    if (nm < 450) return const Color(0xFF6366F1);
    if (nm < 495) return const Color(0xFF38BDF8);
    if (nm < 570) return const Color(0xFF10B981);
    if (nm < 610) return const Color(0xFFF59E0B);
    return const Color(0xFFEF4444);
  }

  @override
  void paint(Canvas canvas, Size size) {
    final bgRect = RRect.fromRectAndRadius(
      Offset.zero & size,
      const Radius.circular(12),
    );
    canvas.drawRRect(bgRect, Paint()..color = const Color(0xFF0F172A));
    canvas.save();
    canvas.clipRRect(bgRect);

    final w = size.width;
    final h = size.height;
    final cy = h * 0.52;
    final kind = output.simKind;
    final sc = output.scene;
    final t = output.timeSeconds;

    final frameStroke = Paint()
      ..color = const Color(0xFF94A3B8)
      ..style = PaintingStyle.stroke
      ..strokeWidth = 2.0;

    switch (kind) {
      case 'measurement_si':
      case 'measurement_error':
        final rulerLeft = w * 0.10;
        final rulerRight = w * 0.90;
        final rulerY = h * 0.64;
        canvas.drawRRect(
          RRect.fromRectAndRadius(
            Rect.fromLTRB(rulerLeft, rulerY, rulerRight, rulerY + 18),
            const Radius.circular(3),
          ),
          Paint()..color = const Color(0xFF334155),
        );
        final tickPaint = Paint()
          ..color = const Color(0xFFCBD5E1)
          ..strokeWidth = 1.2;
        for (var i = 0; i <= 20; i++) {
          final tx = rulerLeft + ((rulerRight - rulerLeft) * i) / 20;
          final th = i % 5 == 0 ? 9.0 : 5.0;
          canvas.drawLine(Offset(tx, rulerY), Offset(tx, rulerY + th), tickPaint);
        }
        final ratio = (sc['ratio'] ?? 0.5).clamp(0.06, 0.95);
        final objLeft = rulerLeft + 6;
        final objW = (rulerRight - rulerLeft - 16) * ratio;
        final objRight = objLeft + objW;
        canvas.drawRRect(
          RRect.fromRectAndRadius(
            Rect.fromLTWH(objLeft, rulerY - 22, objW, 16),
            const Radius.circular(4),
          ),
          Paint()..color = const Color(0xFF38BDF8),
        );
        // Caliper jaws
        final jawPaint = Paint()..color = const Color(0xFFF59E0B);
        canvas.drawRect(Rect.fromLTWH(objLeft - 4, rulerY - 30, 4, 34), jawPaint);
        canvas.drawRect(Rect.fromLTWH(objRight, rulerY - 30, 4, 34), jawPaint);
        final absErr = sc['absErr'] ?? 0.0;
        if (absErr > 0) {
          final bandHalf = (absErr * 3.2).clamp(2.5, 14.0);
          canvas.drawRect(
            Rect.fromLTRB(
              objRight - bandHalf,
              rulerY - 28,
              objRight + bandHalf,
              rulerY - 4,
            ),
            Paint()..color = const Color(0xFFF59E0B).withValues(alpha: 0.28),
          );
        }

      case 'math_trig_toolkit':
        final cVal = math.max(1.0, sc['c'] ?? 20.0);
        final opp = sc['oppA'] ?? 10.0;
        final adj = sc['adjB'] ?? 17.3;
        final scale = math.min(w * 0.56, h * 0.64) / cVal;
        final ox = w * 0.20;
        final oy = h * 0.80;
        final tx = (ox + adj * scale).clamp(w * 0.26, w * 0.86);
        final ty = (oy - opp * scale).clamp(h * 0.14, h * 0.75);
        // Right-angle marker at (tx, oy)
        canvas.drawRect(
          Rect.fromLTWH(tx - 8, oy - 8, 8, 8),
          Paint()
            ..color = const Color(0xFF64748B)
            ..style = PaintingStyle.stroke
            ..strokeWidth = 1.2,
        );
        _drawArrow(canvas, Offset(ox, oy), Offset(tx, oy), const Color(0xFF38BDF8), 2.8);
        _drawArrow(canvas, Offset(tx, oy), Offset(tx, ty), const Color(0xFF10B981), 2.8);
        _drawArrow(canvas, Offset(ox, oy), Offset(tx, ty), const Color(0xFFF59E0B), 3.2);

      case 'vector_addition':
        final aMag = sc['A'] ?? 10.0;
        final bMag = sc['B'] ?? 8.0;
        final deg = sc['theta'] ?? 60.0;
        final rx = sc['Rx'] ?? 14.0;
        final ry = sc['Ry'] ?? 6.9;
        final rad = deg * math.pi / 180;
        final maxSpan = math.max(2.0, aMag.abs() + bMag.abs());
        final scale = math.min(w * 0.54, h * 0.62) / maxSpan;
        final ox = w * 0.24;
        final oy = h * 0.76;
        final aTip = Offset(ox + aMag * scale, oy);
        final bTip = Offset(
          ox + bMag * math.cos(rad) * scale,
          oy - bMag * math.sin(rad) * scale,
        );
        final rTip = Offset(ox + rx * scale, oy - ry * scale);
        _drawDashedLine(canvas, aTip, rTip, const Color(0xFF64748B));
        _drawDashedLine(canvas, bTip, rTip, const Color(0xFF64748B));
        _drawArrow(canvas, Offset(ox, oy), aTip, const Color(0xFF38BDF8), 2.8);
        _drawArrow(canvas, Offset(ox, oy), bTip, const Color(0xFF10B981), 2.8);
        _drawArrow(canvas, Offset(ox, oy), rTip, const Color(0xFFF59E0B), 3.3);

      case 'motion_graphs':
      case 'kinematics_1d':
        final trackY = h * 0.74;
        canvas.drawLine(Offset(w * 0.08, trackY), Offset(w * 0.92, trackY), frameStroke);
        for (var i = 0; i <= 8; i++) {
          final tx = w * 0.08 + ((w * 0.84) * i) / 8;
          canvas.drawLine(Offset(tx, trackY), Offset(tx, trackY + 6), frameStroke);
        }
        final xCur = sc['xCur'] ?? 10.0;
        final normX = ((xCur + 20) / 100).clamp(0.05, 0.92);
        final cartX = w * 0.12 + normX * (w * 0.72);
        canvas.drawRRect(
          RRect.fromRectAndRadius(
            Rect.fromCenter(center: Offset(cartX, trackY - 15), width: 38, height: 18),
            const Radius.circular(5),
          ),
          Paint()..color = const Color(0xFF6366F1),
        );
        canvas.drawCircle(Offset(cartX - 11, trackY - 4), 4.5, Paint()..color = const Color(0xFFCBD5E1));
        canvas.drawCircle(Offset(cartX + 11, trackY - 4), 4.5, Paint()..color = const Color(0xFFCBD5E1));
        final vCur = sc['vCur'] ?? 0.0;
        final vDx = (vCur * 3.0).clamp(-48.0, 48.0);
        if (vDx.abs() >= 4) {
          _drawArrow(
            canvas,
            Offset(cartX, trackY - 15),
            Offset(cartX + vDx, trackY - 15),
            const Color(0xFF10B981),
            2.6,
          );
        }
        final acc = sc['a'] ?? 0.0;
        final aDx = (acc * 7.5).clamp(-42.0, 42.0);
        if (aDx.abs() >= 4) {
          _drawArrow(
            canvas,
            Offset(cartX, trackY - 31),
            Offset(cartX + aDx, trackY - 31),
            const Color(0xFFF59E0B),
            2.2,
          );
        }

      case 'projectile_freefall':
        final groundY = h * 0.84;
        canvas.drawLine(Offset(w * 0.08, groundY), Offset(w * 0.92, groundY), frameStroke);
        final rangeL = math.max(0.5, sc['rangeL'] ?? 40.0);
        final hMax = math.max(0.5, sc['hMax'] ?? 15.0);
        final xScale = (w * 0.76) / math.max(60.0, rangeL * 1.15);
        final yScale = (h * 0.64) / math.max(25.0, hMax * 1.25);
        final ox = w * 0.12;
        final arc = Path()..moveTo(ox, groundY);
        for (var i = 1; i <= 24; i++) {
          final frac = i / 24;
          final px = ox + (rangeL * frac) * xScale;
          final py = groundY - (4 * hMax * frac * (1 - frac)) * yScale;
          arc.lineTo(px.clamp(ox, w * 0.92), py.clamp(h * 0.10, groundY));
        }
        canvas.drawPath(
          arc,
          Paint()
            ..color = const Color(0xFF38BDF8).withValues(alpha: 0.65)
            ..style = PaintingStyle.stroke
            ..strokeWidth = 1.8,
        );
        final bx = (ox + (sc['xCur'] ?? rangeL * 0.5) * xScale).clamp(ox, w * 0.92);
        final by = (groundY - (sc['yCur'] ?? hMax) * yScale).clamp(h * 0.12, groundY);
        final vx = sc['vx'] ?? 10.0;
        final vyCur = sc['vyCur'] ?? 0.0;
        _drawArrow(
          canvas,
          Offset(bx, by),
          Offset((bx + vx * 1.2).clamp(12, w - 12), by),
          const Color(0xFF38BDF8),
          2.0,
        );
        if (vyCur.abs() > 0.8) {
          _drawArrow(
            canvas,
            Offset(bx, by),
            Offset(bx, (by - vyCur * 1.2).clamp(10, groundY)),
            const Color(0xFF10B981),
            2.0,
          );
        }
        canvas.drawCircle(Offset(bx, by), 6.0, Paint()..color = const Color(0xFFF59E0B));

      case 'newton_dynamics':
        final surfY = h * 0.76;
        canvas.drawLine(Offset(w * 0.08, surfY), Offset(w * 0.92, surfY), frameStroke);
        for (var i = 0; i < 12; i++) {
          final hx = w * 0.10 + i * ((w * 0.80) / 12);
          canvas.drawLine(
            Offset(hx, surfY),
            Offset(hx - 6, surfY + 7),
            Paint()
              ..color = const Color(0xFF64748B)
              ..strokeWidth = 1.2,
          );
        }
        final m = (sc['m'] ?? 4.0).clamp(1.0, 20.0);
        final bw = 32.0 + m * 1.1;
        final bh = 24.0 + m * 0.6;
        final disp = ((sc['xDisp'] ?? 0.0) * 3.5) % (w * 0.42);
        final bx = (w * 0.28 + disp).clamp(w * 0.20, w * 0.72);
        final blockCenter = Offset(bx, surfY - bh / 2);
        canvas.drawRRect(
          RRect.fromRectAndRadius(
            Rect.fromCenter(center: blockCenter, width: bw, height: bh),
            const Radius.circular(6),
          ),
          Paint()..color = const Color(0xFF4F46E5),
        );
        final fPull = sc['F'] ?? 20.0;
        final fFric = sc['fActual'] ?? 8.0;
        if (fPull > 0.5) {
          _drawArrow(
            canvas,
            Offset(bx + bw / 2, blockCenter.dy),
            Offset((bx + bw / 2 + 10 + fPull * 0.9).clamp(0, w - 10), blockCenter.dy),
            const Color(0xFF10B981),
            2.8,
          );
        }
        if (fFric > 0.5) {
          _drawArrow(
            canvas,
            Offset(bx - bw / 2, surfY - 4),
            Offset((bx - bw / 2 - 8 - fFric * 0.9).clamp(10, w), surfY - 4),
            const Color(0xFFEF4444),
            2.4,
          );
        }

      case 'energy_skate_ramp':
        final rampLeft = w * 0.10;
        final rampRight = w * 0.68;
        final rampMid = (rampLeft + rampRight) / 2;
        final rampHalf = (rampRight - rampLeft) / 2;
        final topY = h * 0.22;
        final botY = h * 0.80;
        final ramp = Path();
        for (var i = 0; i <= 24; i++) {
          final u = -1.0 + (2.0 * i) / 24;
          final rx = rampMid + u * rampHalf;
          final ry = botY - (botY - topY) * u * u;
          if (i == 0) {
            ramp.moveTo(rx, ry);
          } else {
            ramp.lineTo(rx, ry);
          }
        }
        canvas.drawPath(ramp, frameStroke..strokeWidth = 2.6);
        final osc = (sc['osc'] ?? 0.7).clamp(-1.0, 1.0);
        final eTot = math.max(1.0, sc['eTotal'] ?? 100.0);
        final ep = (sc['ep'] ?? 50.0).clamp(0.0, eTot);
        final ek = (sc['ek'] ?? 50.0).clamp(0.0, eTot);
        final qHeat = (sc['qHeat'] ?? 0.0).clamp(0.0, eTot);
        final mechRatio = ((ep + ek) / eTot).clamp(0.05, 1.0);
        final uSkate = osc * math.sqrt(mechRatio);
        final sx = rampMid + uSkate * rampHalf;
        final sy = botY - (botY - topY) * uSkate * uSkate - 6;
        canvas.drawCircle(Offset(sx, sy), 6.5, Paint()..color = const Color(0xFFF59E0B));
        // Energy bars (Ep, Ek, Q)
        final barMaxH = h * 0.58;
        final barBaseY = h * 0.82;
        final bars = [
          (val: ep, col: const Color(0xFF38BDF8)),
          (val: ek, col: const Color(0xFF10B981)),
          (val: qHeat, col: const Color(0xFFEF4444)),
        ];
        for (var i = 0; i < bars.length; i++) {
          final bx = w * 0.75 + i * 16;
          final bh = ((bars[i].val / eTot) * barMaxH).clamp(2.0, barMaxH);
          canvas.drawRRect(
            RRect.fromRectAndRadius(
              Rect.fromLTWH(bx, barBaseY - bh, 10, bh),
              const Radius.circular(3),
            ),
            Paint()..color = bars[i].col,
          );
        }

      case 'momentum_collisions':
        final trackY = h * 0.76;
        canvas.drawLine(Offset(w * 0.08, trackY), Offset(w * 0.92, trackY), frameStroke);
        final m1 = (sc['m1'] ?? 2.0).clamp(0.5, 12.0);
        final m2 = (sc['m2'] ?? 3.0).clamp(0.5, 12.0);
        final v1f = sc['v1f'] ?? -1.0;
        final v2f = sc['v2f'] ?? 3.0;
        final phase = sc['phase'] ?? 0.0;
        final collided = (sc['collided'] ?? 0.0) > 0.5;
        final w1 = 28.0 + m1 * 1.4;
        final w2 = 28.0 + m2 * 1.4;
        double x1;
        double x2;
        if (!collided) {
          final prog = (phase / 1.6).clamp(0.0, 1.0);
          x1 = w * 0.20 + prog * (w * 0.28 - w1 / 2);
          x2 = w * 0.78 - prog * (w * 0.26 - w2 / 2);
        } else {
          final dt = (phase - 1.6).clamp(0.0, 2.4);
          x1 = (w * 0.48 - w1 / 2 + v1f * dt * 8).clamp(w * 0.14, w * 0.80);
          x2 = (w * 0.52 + w2 / 2 + v2f * dt * 8).clamp(w * 0.20, w * 0.86);
        }
        canvas.drawRRect(
          RRect.fromRectAndRadius(
            Rect.fromCenter(center: Offset(x1, trackY - 14), width: w1, height: 22),
            const Radius.circular(5),
          ),
          Paint()..color = const Color(0xFF38BDF8),
        );
        canvas.drawRRect(
          RRect.fromRectAndRadius(
            Rect.fromCenter(center: Offset(x2, trackY - 14), width: w2, height: 22),
            const Radius.circular(5),
          ),
          Paint()..color = const Color(0xFFF59E0B),
        );
        final u1 = collided ? v1f : 5.0;
        final u2 = collided ? v2f : -3.0;
        if (u1.abs() > 0.3) {
          _drawArrow(
            canvas,
            Offset(x1, trackY - 30),
            Offset(x1 + (u1 * 4.5).clamp(-36.0, 36.0), trackY - 30),
            const Color(0xFF38BDF8),
            2.2,
          );
        }
        if (u2.abs() > 0.3) {
          _drawArrow(
            canvas,
            Offset(x2, trackY - 30),
            Offset(x2 + (u2 * 4.5).clamp(-36.0, 36.0), trackY - 30),
            const Color(0xFFF59E0B),
            2.2,
          );
        }

      case 'rotational_statics':
        final tiltRad = ((sc['tilt'] ?? 0.0) * math.pi) / 180;
        final balanced = (sc['balanced'] ?? 0.0) > 0.5;
        final pivot = Offset(w * 0.5, cy + 4);
        final fulcrum = Path()
          ..moveTo(pivot.dx, pivot.dy)
          ..lineTo(pivot.dx - 16, h * 0.86)
          ..lineTo(pivot.dx + 16, h * 0.86)
          ..close();
        canvas.drawPath(fulcrum, Paint()..color = const Color(0xFF475569));
        canvas.save();
        canvas.translate(pivot.dx, pivot.dy);
        canvas.rotate(tiltRad);
        canvas.drawRRect(
          RRect.fromRectAndRadius(
            Rect.fromCenter(center: Offset.zero, width: w * 0.74, height: 8),
            const Radius.circular(4),
          ),
          Paint()..color = balanced ? const Color(0xFF10B981) : const Color(0xFF6366F1),
        );
        final x1 = -((sc['d1'] ?? 0.8) / 2.4) * (w * 0.34);
        final x2 = ((sc['d2'] ?? 1.2) / 2.4) * (w * 0.34);
        canvas.drawRRect(
          RRect.fromRectAndRadius(Rect.fromLTWH(x1 - 13, 8, 26, 20), const Radius.circular(4)),
          Paint()..color = const Color(0xFFF59E0B),
        );
        canvas.drawRRect(
          RRect.fromRectAndRadius(Rect.fromLTWH(x2 - 13, 8, 26, 20), const Radius.circular(4)),
          Paint()..color = const Color(0xFF38BDF8),
        );
        canvas.restore();

      case 'universal_gravitation':
        final center = Offset(w * 0.5, cy);
        final rKm = sc['rKm'] ?? 8000.0;
        final orbR = (22.0 + ((rKm - 6400) / 12800) * (math.min(w, h) * 0.25))
            .clamp(22.0, math.min(w, h) * 0.42);
        final ang = sc['ang'] ?? 0.8;
        canvas.drawCircle(
          center,
          orbR,
          Paint()
            ..color = const Color(0xFF475569)
            ..style = PaintingStyle.stroke
            ..strokeWidth = 1.6,
        );
        canvas.drawCircle(center, 18, Paint()..color = const Color(0xFF2563EB));
        final sat = Offset(
          center.dx + orbR * math.cos(ang),
          center.dy - orbR * math.sin(ang),
        );
        _drawArrow(
          canvas,
          sat,
          Offset(sat.dx - 15 * math.cos(ang), sat.dy + 15 * math.sin(ang)),
          const Color(0xFFFB7185),
          2.0,
        );
        _drawArrow(
          canvas,
          sat,
          Offset(sat.dx - 18 * math.sin(ang), sat.dy - 18 * math.cos(ang)),
          const Color(0xFF10B981),
          2.0,
        );
        canvas.drawCircle(sat, 5.5, Paint()..color = const Color(0xFFF59E0B));

      case 'buoyancy_archimedes':
        final tank = Rect.fromCenter(
          center: Offset(w * 0.5, cy + 8),
          width: w * 0.54,
          height: h * 0.68,
        );
        canvas.drawRRect(RRect.fromRectAndRadius(tank, const Radius.circular(8)), frameStroke);
        final surfY = tank.top + tank.height * 0.34;
        final water = Rect.fromLTRB(tank.left + 2, surfY, tank.right - 2, tank.bottom - 2);
        canvas.drawRect(water, Paint()..color = const Color(0xFF0EA5E9).withValues(alpha: 0.34));
        const boxSize = 30.0;
        final floats = (sc['floats'] ?? 1.0) > 0.5;
        final subRatio = (sc['subRatio'] ?? 0.6).clamp(0.08, 1.0);
        final boxTop = floats
            ? surfY - boxSize * (1 - subRatio)
            : tank.bottom - 3 - boxSize;
        final boxCenter = Offset(w * 0.5, boxTop + boxSize / 2);
        canvas.drawRRect(
          RRect.fromRectAndRadius(
            Rect.fromLTWH(w * 0.5 - boxSize / 2, boxTop, boxSize, boxSize),
            const Radius.circular(6),
          ),
          Paint()..color = const Color(0xFFF59E0B),
        );
        final faLen = (10.0 + (sc['fa'] ?? 15.0) * 0.45).clamp(10.0, 30.0);
        final fgLen = (10.0 + (sc['fg'] ?? 15.0) * 0.45).clamp(10.0, 30.0);
        _drawArrow(
          canvas,
          boxCenter,
          Offset(boxCenter.dx, (boxCenter.dy - faLen).clamp(8, h - 8)),
          const Color(0xFF38BDF8),
          2.4,
        );
        _drawArrow(
          canvas,
          boxCenter,
          Offset(boxCenter.dx, (boxCenter.dy + fgLen).clamp(8, h - 8)),
          const Color(0xFFEF4444),
          2.4,
        );

      case 'humidity_surface_tension':
        final tank = Rect.fromCenter(
          center: Offset(w * 0.5, cy + 12),
          width: w * 0.54,
          height: h * 0.62,
        );
        canvas.drawRRect(RRect.fromRectAndRadius(tank, const Radius.circular(8)), frameStroke);
        final water = Rect.fromLTRB(tank.left + 2, cy + 10, tank.right - 2, tank.bottom - 2);
        canvas.drawRect(water, Paint()..color = const Color(0xFF0EA5E9).withValues(alpha: 0.32));
        final phi = (sc['phi'] ?? 60.0).clamp(0.0, 100.0);
        final dropCount = (2 + (phi / 100) * 10).round();
        for (var i = 0; i < dropCount; i++) {
          final dx = tank.left + 14 + ((i * 29) % (tank.width - 28).toInt());
          final dy = h * 0.18 + ((i * 13) % 26);
          canvas.drawCircle(
            Offset(dx.toDouble(), dy),
            2.3,
            Paint()..color = const Color(0xFF38BDF8).withValues(alpha: 0.35 + 0.55 * (phi / 100)),
          );
        }
        final rise = ((sc['hMm'] ?? 28.0) * 0.8).clamp(8.0, h * 0.38);
        final tubeW = ((sc['rMm'] ?? 0.5) * 10).clamp(6.0, 22.0);
        final colTop = cy + 10 - rise;
        canvas.drawRect(
          Rect.fromLTRB(w * 0.5 - tubeW / 2, colTop, w * 0.5 + tubeW / 2, tank.bottom - 4),
          Paint()..color = const Color(0xFF38BDF8).withValues(alpha: 0.68),
        );
        final meniscus = Path()
          ..moveTo(w * 0.5 - tubeW / 2, colTop)
          ..quadraticBezierTo(w * 0.5, colTop + 4, w * 0.5 + tubeW / 2, colTop);
        canvas.drawPath(
          meniscus,
          Paint()
            ..color = const Color(0xFFE0F2FE)
            ..style = PaintingStyle.stroke
            ..strokeWidth = 1.6,
        );
        canvas.drawLine(
          Offset(w * 0.5 - tubeW / 2, h * 0.14),
          Offset(w * 0.5 - tubeW / 2, tank.bottom - 4),
          frameStroke,
        );
        canvas.drawLine(
          Offset(w * 0.5 + tubeW / 2, h * 0.14),
          Offset(w * 0.5 + tubeW / 2, tank.bottom - 4),
          frameStroke,
        );

      case 'solids_elasticity_young':
        final ext = ((sc['deltaLMm'] ?? 4.0) * 3.0).clamp(2.0, w * 0.18);
        final barH = (12.0 + (sc['sMm2'] ?? 30.0) * 0.22).clamp(12.0, 32.0);
        final highStress = (sc['stressMpa'] ?? 200.0) > 500.0;
        canvas.drawRect(
          Rect.fromLTWH(w * 0.12, cy - 34, 12, 68),
          Paint()..color = const Color(0xFF64748B),
        );
        canvas.drawRRect(
          RRect.fromRectAndRadius(
            Rect.fromLTWH(w * 0.12 + 12, cy - barH / 2, w * 0.48 + ext, barH),
            const Radius.circular(4),
          ),
          Paint()..color = highStress ? const Color(0xFFEF4444) : const Color(0xFF4F46E5),
        );
        _drawArrow(
          canvas,
          Offset(w * 0.60 + 14 + ext, cy),
          Offset(w * 0.75 + ext, cy),
          const Color(0xFF10B981),
          3.0,
        );

      case 'kinetic_gas_particles':
      case 'ideal_gas_laws':
        final cylLeft = w * 0.16;
        final cylMaxRight = w * 0.86;
        final cylTop = h * 0.20;
        final cylBot = h * 0.82;
        canvas.drawLine(Offset(cylLeft, cylTop), Offset(cylMaxRight, cylTop), frameStroke);
        canvas.drawLine(Offset(cylLeft, cylBot), Offset(cylMaxRight, cylBot), frameStroke);
        canvas.drawLine(Offset(cylLeft, cylTop), Offset(cylLeft, cylBot), frameStroke);
        final ratio = (sc['pistonRatio'] ?? 0.55).clamp(0.20, 0.94);
        final pistonX = cylLeft + (cylMaxRight - cylLeft) * ratio;
        canvas.drawRect(
          Rect.fromLTWH(pistonX - 5, cylTop + 2, 10, cylBot - cylTop - 4),
          Paint()..color = const Color(0xFF94A3B8),
        );
        canvas.drawLine(
          Offset(pistonX + 5, cy),
          Offset(w * 0.92, cy),
          Paint()
            ..color = const Color(0xFF94A3B8)
            ..strokeWidth = 4,
        );
        final tempFactor = math.sqrt(((sc['T'] ?? 300.0) / 300.0).clamp(0.3, 3.0));
        final innerW = math.max(18.0, pistonX - cylLeft - 18);
        final innerH = cylBot - cylTop - 18;
        for (var i = 0; i < 10; i++) {
          final phaseX = (i * 0.37 + t * 0.55 * tempFactor * (i.isEven ? 1 : 0.8)) % 1.0;
          final phaseY = (i * 0.61 + t * 0.43 * tempFactor * (i % 3 == 0 ? 1.1 : 0.7)) % 1.0;
          final triX = 1.0 - (2.0 * phaseX - 1.0).abs();
          final triY = 1.0 - (2.0 * phaseY - 1.0).abs();
          final px = cylLeft + 7 + triX * innerW;
          final py = cylTop + 9 + triY * innerH;
          canvas.drawCircle(
            Offset(px, py),
            3.3,
            Paint()..color = tempFactor > 1.15 ? const Color(0xFFF59E0B) : const Color(0xFF38BDF8),
          );
        }

      case 'calorimetry_heating':
        final vessel = Rect.fromCenter(
          center: Offset(w * 0.44, cy + 8),
          width: w * 0.42,
          height: h * 0.64,
        );
        canvas.drawRRect(RRect.fromRectAndRadius(vessel, const Radius.circular(8)), frameStroke);
        final tCurC = sc['tCurC'] ?? 20.0;
        final liqRect = Rect.fromLTRB(
          vessel.left + 3,
          vessel.top + vessel.height * 0.34,
          vessel.right - 3,
          vessel.bottom - 3,
        );
        canvas.drawRect(
          liqRect,
          Paint()
            ..color = (tCurC <= 0.5 ? const Color(0xFFBAE6FD) : const Color(0xFF0EA5E9))
                .withValues(alpha: 0.38),
        );
        if (tCurC <= 0.5) {
          // Floating ice cubes at <= 0°C
          canvas.drawRRect(
            RRect.fromRectAndRadius(
              Rect.fromLTWH(liqRect.left + 10, liqRect.top + 4, 16, 12),
              const Radius.circular(3),
            ),
            Paint()..color = const Color(0xFFE0F2FE).withValues(alpha: 0.85),
          );
          canvas.drawRRect(
            RRect.fromRectAndRadius(
              Rect.fromLTWH(liqRect.right - 28, liqRect.top + 6, 16, 12),
              const Radius.circular(3),
            ),
            Paint()..color = const Color(0xFFE0F2FE).withValues(alpha: 0.85),
          );
        }
        // Heater coil at bottom
        final glow = ((sc['powerKw'] ?? 1.5) / 4.0).clamp(0.35, 1.0);
        final coilPaint = Paint()
          ..color = const Color(0xFFEF4444).withValues(alpha: glow)
          ..style = PaintingStyle.stroke
          ..strokeWidth = 2.6;
        final coil = Path()..moveTo(vessel.left + 12, vessel.bottom - 9);
        for (var i = 0; i < 5; i++) {
          final cx = vessel.left + 16 + i * ((vessel.width - 32) / 4);
          coil.lineTo(cx, vessel.bottom - (i.isEven ? 15 : 6));
        }
        canvas.drawPath(coil, coilPaint);
        // Side thermometer
        final thX = w * 0.76;
        final thTop = h * 0.18;
        final thBot = h * 0.80;
        canvas.drawRRect(
          RRect.fromRectAndRadius(
            Rect.fromLTRB(thX - 4, thTop, thX + 4, thBot),
            const Radius.circular(4),
          ),
          frameStroke,
        );
        final mercFrac = ((tCurC + 30) / 130).clamp(0.08, 1.0);
        final mercTop = thBot - (thBot - thTop - 4) * mercFrac;
        canvas.drawRect(
          Rect.fromLTRB(thX - 2.5, mercTop, thX + 2.5, thBot),
          Paint()..color = const Color(0xFFEF4444),
        );
        canvas.drawCircle(Offset(thX, thBot + 3), 6.5, Paint()..color = const Color(0xFFEF4444));

      case 'thermodynamic_engine':
        final hotRect = Rect.fromCenter(center: Offset(w * 0.20, cy), width: 46, height: 52);
        final coldRect = Rect.fromCenter(center: Offset(w * 0.80, cy), width: 46, height: 52);
        final engCenter = Offset(w * 0.50, cy - 6);
        canvas.drawRRect(
          RRect.fromRectAndRadius(hotRect, const Radius.circular(8)),
          Paint()..color = const Color(0xFFEF4444).withValues(alpha: 0.85),
        );
        canvas.drawRRect(
          RRect.fromRectAndRadius(coldRect, const Radius.circular(8)),
          Paint()..color = const Color(0xFF3B82F6).withValues(alpha: 0.85),
        );
        canvas.drawCircle(engCenter, 20, Paint()..color = const Color(0xFFF59E0B));
        _drawArrow(
          canvas,
          Offset(hotRect.right + 4, cy - 6),
          Offset(engCenter.dx - 22, cy - 6),
          const Color(0xFFFB7185),
          3.2,
        );
        _drawArrow(
          canvas,
          Offset(engCenter.dx + 22, cy - 6),
          Offset(coldRect.left - 4, cy - 6),
          const Color(0xFF38BDF8),
          2.4,
        );
        final etaFrac = ((sc['eta'] ?? 40.0) / 100.0).clamp(0.12, 0.90);
        _drawArrow(
          canvas,
          Offset(engCenter.dx, engCenter.dy + 22),
          Offset(engCenter.dx, engCenter.dy + 26 + etaFrac * 26),
          const Color(0xFF10B981),
          2.2 + etaFrac * 2.0,
        );

      case 'coulomb_electric_field':
        final q1 = sc['q1'] ?? 4.0;
        final q2 = sc['q2'] ?? -4.0;
        final distNorm = ((sc['distCm'] ?? 20.0) / 50.0).clamp(0.16, 1.0);
        final halfGap = 24.0 + distNorm * (w * 0.26);
        final p1 = Offset(w * 0.5 - halfGap, cy);
        final p2 = Offset(w * 0.5 + halfGap, cy);
        Color chargeCol(double q) => q > 0
            ? const Color(0xFFEF4444)
            : q < 0
            ? const Color(0xFF3B82F6)
            : const Color(0xFF64748B);
        if (q1 != 0 && q2 != 0) {
          final attractive = (sc['attractive'] ?? 0.0) > 0.5;
          if (attractive) {
            _drawArrow(canvas, Offset(p1.dx + 16, cy), Offset(p1.dx + 36, cy), const Color(0xFF10B981), 2.5);
            _drawArrow(canvas, Offset(p2.dx - 16, cy), Offset(p2.dx - 36, cy), const Color(0xFF10B981), 2.5);
          } else {
            _drawArrow(canvas, Offset(p1.dx - 16, cy), Offset((p1.dx - 36).clamp(10, w), cy), const Color(0xFFF59E0B), 2.5);
            _drawArrow(canvas, Offset(p2.dx + 16, cy), Offset((p2.dx + 36).clamp(0, w - 10), cy), const Color(0xFFF59E0B), 2.5);
          }
        }
        canvas.drawCircle(p1, 14, Paint()..color = chargeCol(q1));
        canvas.drawCircle(p2, 14, Paint()..color = chargeCol(q2));

      case 'capacitor_lab':
        final plateH = (36.0 + ((sc['areaCm2'] ?? 100.0) / 400.0) * (h * 0.42)).clamp(34.0, h * 0.74);
        final gap = (18.0 + ((sc['gapMm'] ?? 2.0) / 10.0) * (w * 0.24)).clamp(18.0, w * 0.34);
        final leftX = w * 0.5 - gap / 2;
        final rightX = w * 0.5 + gap / 2;
        // Leads
        canvas.drawLine(Offset(w * 0.16, cy), Offset(leftX - 6, cy), frameStroke);
        canvas.drawLine(Offset(rightX + 6, cy), Offset(w * 0.84, cy), frameStroke);
        // Dielectric slab
        canvas.drawRect(
          Rect.fromCenter(center: Offset(w * 0.5, cy), width: gap - 8, height: plateH - 8),
          Paint()..color = const Color(0xFF38BDF8).withValues(alpha: 0.16),
        );
        // Plates
        canvas.drawRRect(
          RRect.fromRectAndRadius(
            Rect.fromCenter(center: Offset(leftX - 3, cy), width: 6, height: plateH),
            const Radius.circular(2),
          ),
          Paint()..color = const Color(0xFFEF4444),
        );
        canvas.drawRRect(
          RRect.fromRectAndRadius(
            Rect.fromCenter(center: Offset(rightX + 3, cy), width: 6, height: plateH),
            const Radius.circular(2),
          ),
          Paint()..color = const Color(0xFF3B82F6),
        );
        final uAlpha = (((sc['U'] ?? 100.0) / 200.0)).clamp(0.25, 1.0);
        for (final frac in [-0.3, 0.0, 0.3]) {
          final ay = cy + plateH * frac;
          _drawArrow(
            canvas,
            Offset(leftX + 3, ay),
            Offset(rightX - 3, ay),
            const Color(0xFFF59E0B).withValues(alpha: uAlpha),
            1.8,
          );
        }

      case 'ohm_circuit_lab':
      case 'series_parallel_circuits':
      case 'kirchhoff_networks':
        final loop = Rect.fromCenter(
          center: Offset(w * 0.5, cy),
          width: w * 0.68,
          height: h * 0.62,
        );
        canvas.drawRRect(RRect.fromRectAndRadius(loop, const Radius.circular(8)), frameStroke);
        // Battery symbol on left vertical branch
        canvas.drawLine(
          Offset(loop.left - 8, cy - 5),
          Offset(loop.left + 8, cy - 5),
          Paint()
            ..color = const Color(0xFFEF4444)
            ..strokeWidth = 2.8,
        );
        canvas.drawLine(
          Offset(loop.left - 5, cy + 4),
          Offset(loop.left + 5, cy + 4),
          Paint()
            ..color = const Color(0xFF38BDF8)
            ..strokeWidth = 2.4,
        );
        if (kind == 'kirchhoff_networks') {
          canvas.drawLine(Offset(w * 0.5, loop.top), Offset(w * 0.5, loop.bottom), frameStroke);
          canvas.drawCircle(Offset(w * 0.5, loop.top), 4.5, Paint()..color = const Color(0xFFF59E0B));
          canvas.drawCircle(Offset(w * 0.5, loop.bottom), 4.5, Paint()..color = const Color(0xFF38BDF8));
          canvas.drawRRect(
            RRect.fromRectAndRadius(
              Rect.fromCenter(center: Offset(w * 0.5, cy), width: 14, height: 30),
              const Radius.circular(3),
            ),
            Paint()..color = const Color(0xFF10B981),
          );
          final i3 = sc['i3'] ?? 1.5;
          _drawArrow(
            canvas,
            Offset(w * 0.5 + 14, cy - 12),
            Offset(w * 0.5 + 14, cy + (i3 >= 0 ? 14 : -26)),
            const Color(0xFFF59E0B),
            2.0,
          );
        } else if (kind == 'series_parallel_circuits' && (sc['parallel'] ?? 0.0) > 0.5) {
          final midY = loop.top + 24;
          canvas.drawLine(Offset(loop.left + 16, midY), Offset(loop.right - 16, midY), frameStroke);
          canvas.drawLine(Offset(loop.left + 16, loop.top), Offset(loop.left + 16, midY), frameStroke);
          canvas.drawLine(Offset(loop.right - 16, loop.top), Offset(loop.right - 16, midY), frameStroke);
          canvas.drawRRect(
            RRect.fromRectAndRadius(
              Rect.fromCenter(center: Offset(w * 0.5, loop.top), width: 38, height: 12),
              const Radius.circular(3),
            ),
            Paint()..color = const Color(0xFF4F46E5),
          );
          canvas.drawRRect(
            RRect.fromRectAndRadius(
              Rect.fromCenter(center: Offset(w * 0.5, midY), width: 38, height: 12),
              const Radius.circular(3),
            ),
            Paint()..color = const Color(0xFF0EA5E9),
          );
        } else {
          canvas.drawRRect(
            RRect.fromRectAndRadius(
              Rect.fromCenter(center: Offset(w * 0.36, loop.top), width: 34, height: 13),
              const Radius.circular(3),
            ),
            Paint()..color = const Color(0xFF4F46E5),
          );
          if (kind == 'series_parallel_circuits') {
            canvas.drawRRect(
              RRect.fromRectAndRadius(
                Rect.fromCenter(center: Offset(w * 0.64, loop.top), width: 34, height: 13),
                const Radius.circular(3),
              ),
              Paint()..color = const Color(0xFF0EA5E9),
            );
          } else {
            final curI = (sc['I'] ?? 1.5).clamp(0.1, 6.0);
            final glowR = (10.0 + curI * 2.8).clamp(10.0, 24.0);
            canvas.drawCircle(
              Offset(loop.right, cy),
              glowR,
              Paint()..color = const Color(0xFFF59E0B).withValues(alpha: 0.25),
            );
            canvas.drawCircle(Offset(loop.right, cy), 8.5, Paint()..color = const Color(0xFFF59E0B));
          }
        }

      case 'current_in_media_electrolysis':
        final bath = Rect.fromCenter(
          center: Offset(w * 0.5, cy + 4),
          width: w * 0.56,
          height: h * 0.64,
        );
        canvas.drawRRect(RRect.fromRectAndRadius(bath, const Radius.circular(8)), frameStroke);
        canvas.drawRect(
          Rect.fromLTRB(bath.left + 2, bath.top + 18, bath.right - 2, bath.bottom - 2),
          Paint()..color = const Color(0xFF0EA5E9).withValues(alpha: 0.3),
        );
        canvas.drawRect(
          Rect.fromLTWH(bath.left + 22, bath.top + 8, 12, bath.height - 20),
          Paint()..color = const Color(0xFFEF4444),
        );
        final coat = ((sc['massG'] ?? 2.0) * 1.4).clamp(2.0, 12.0);
        canvas.drawRect(
          Rect.fromLTWH(bath.right - 34 - coat, bath.top + 20, coat, bath.height - 32),
          Paint()..color = const Color(0xFFF59E0B),
        );
        canvas.drawRect(
          Rect.fromLTWH(bath.right - 34, bath.top + 8, 12, bath.height - 20),
          Paint()..color = const Color(0xFF3B82F6),
        );
        for (var i = 0; i < 4; i++) {
          final prog = ((t * 0.45 + i * 0.25) % 1.0);
          final ix = bath.left + 38 + prog * (bath.width - 78);
          final iy = bath.top + 28 + i * 13;
          _drawArrow(
            canvas,
            Offset(ix, iy),
            Offset(ix + 10, iy),
            const Color(0xFFFBBF24),
            1.6,
          );
        }

      case 'magnetic_induction':
        final magNorm = (sc['magnetPos'] ?? math.cos(t * 2.5)).clamp(-1.0, 1.0);
        final magLeft = w * 0.13 + magNorm * 16.0;
        final magMid = magLeft + 32;
        final magRight = magLeft + 64;
        final bStrength = ((sc['B'] ?? 0.5) / 1.2).clamp(0.35, 1.0);
        // Closed N -> S dipole magnetic field lines (maydon chiziqlari)
        final fieldPaint = Paint()
          ..color = const Color(0xFF38BDF8).withValues(alpha: 0.45 + 0.45 * bStrength)
          ..style = PaintingStyle.stroke
          ..strokeWidth = 1.6;
        for (final spread in [22.0, 38.0, 54.0]) {
          final upper = Path()
            ..moveTo(magRight, cy - 5)
            ..cubicTo(magRight + 46, cy - spread, magLeft - 34, cy - spread, magLeft, cy - 5);
          final lower = Path()
            ..moveTo(magRight, cy + 5)
            ..cubicTo(magRight + 46, cy + spread, magLeft - 34, cy + spread, magLeft, cy + 5);
          canvas.drawPath(upper, fieldPaint);
          canvas.drawPath(lower, fieldPaint);
          _drawArrow(
            canvas,
            Offset(magMid + 8, cy - spread * 0.74),
            Offset(magMid - 6, cy - spread * 0.74),
            const Color(0xFF38BDF8),
            1.5,
          );
          _drawArrow(
            canvas,
            Offset(magMid + 8, cy + spread * 0.74),
            Offset(magMid - 6, cy + spread * 0.74),
            const Color(0xFF38BDF8),
            1.5,
          );
        }
        for (final dy in [-7.0, 0.0, 7.0]) {
          _drawArrow(
            canvas,
            Offset(magRight, cy + dy),
            Offset(w * 0.75, cy + dy * 1.15),
            const Color(0xFF38BDF8),
            1.5,
          );
        }
        canvas.drawRRect(
          RRect.fromRectAndRadius(
            Rect.fromLTWH(magLeft, cy - 14, 32, 28),
            const Radius.circular(4),
          ),
          Paint()..color = const Color(0xFF3B82F6),
        );
        canvas.drawRRect(
          RRect.fromRectAndRadius(
            Rect.fromLTWH(magMid, cy - 14, 32, 28),
            const Radius.circular(4),
          ),
          Paint()..color = const Color(0xFFEF4444),
        );
        final coilPaint = Paint()
          ..color = const Color(0xFFF59E0B)
          ..style = PaintingStyle.stroke
          ..strokeWidth = 2.5;
        for (var i = 0; i < 5; i++) {
          canvas.drawOval(
            Rect.fromCenter(center: Offset(w * 0.54 + i * 12, cy), width: 13, height: 52),
            coilPaint,
          );
        }
        // Lenz galvanometer needle
        final galv = Offset(w * 0.87, cy);
        canvas.drawCircle(galv, 15, frameStroke);
        final needleAng = -math.pi / 2 + ((sc['emfCur'] ?? 0.0) / 15.0).clamp(-1.0, 1.0) * 1.1;
        canvas.drawLine(
          galv,
          Offset(galv.dx + 11 * math.cos(needleAng), galv.dy + 11 * math.sin(needleAng)),
          Paint()
            ..color = const Color(0xFF10B981)
            ..strokeWidth = 2.2,
        );

      case 'lc_electromagnetic_wave':
        final loop = Rect.fromCenter(
          center: Offset(w * 0.5, cy),
          width: w * 0.58,
          height: h * 0.58,
        );
        canvas.drawLine(Offset(loop.left, loop.top), Offset(loop.right, loop.top), frameStroke);
        canvas.drawLine(Offset(loop.left, loop.bottom), Offset(loop.right, loop.bottom), frameStroke);
        // Capacitor C on left
        final capTop = cy - 8;
        final capBot = cy + 8;
        canvas.drawLine(Offset(loop.left, loop.top), Offset(loop.left, capTop), frameStroke);
        canvas.drawLine(Offset(loop.left, capBot), Offset(loop.left, loop.bottom), frameStroke);
        canvas.drawLine(
          Offset(loop.left - 14, capTop),
          Offset(loop.left + 14, capTop),
          Paint()
            ..color = const Color(0xFF38BDF8)
            ..strokeWidth = 3.0,
        );
        canvas.drawLine(
          Offset(loop.left - 14, capBot),
          Offset(loop.left + 14, capBot),
          Paint()
            ..color = const Color(0xFF38BDF8)
            ..strokeWidth = 3.0,
        );
        final uRatio = ((sc['uCur'] ?? 10.0) / math.max(1.0, sc['um'] ?? 20.0)).clamp(-1.0, 1.0);
        if (uRatio.abs() > 0.12) {
          _drawArrow(
            canvas,
            Offset(loop.left, uRatio >= 0 ? capTop + 2 : capBot - 2),
            Offset(loop.left, uRatio >= 0 ? capBot - 2 : capTop + 2),
            const Color(0xFFF59E0B),
            1.8,
          );
        }
        // Inductor coil L on right
        final iFrac = math.sqrt(math.max(0.0, 1.0 - uRatio * uRatio));
        final indPaint = Paint()
          ..color = const Color(0xFF10B981)
          ..style = PaintingStyle.stroke
          ..strokeWidth = 2.6;
        for (var i = 0; i < 4; i++) {
          final iy = loop.top + 14 + i * ((loop.height - 28) / 3);
          canvas.drawOval(
            Rect.fromCenter(center: Offset(loop.right, iy), width: 18, height: 12),
            indPaint,
          );
        }
        if (iFrac > 0.15) {
          canvas.drawOval(
            Rect.fromCenter(center: Offset(loop.right, cy), width: 34, height: loop.height * 0.72),
            Paint()
              ..color = const Color(0xFF38BDF8).withValues(alpha: 0.25 + 0.55 * iFrac)
              ..style = PaintingStyle.stroke
              ..strokeWidth = 1.5,
          );
        }

      case 'ac_transformer_lab':
        final core = Rect.fromCenter(
          center: Offset(w * 0.5, cy),
          width: w * 0.34,
          height: h * 0.62,
        );
        canvas.drawRRect(
          RRect.fromRectAndRadius(core, const Radius.circular(8)),
          Paint()
            ..color = const Color(0xFF64748B)
            ..style = PaintingStyle.stroke
            ..strokeWidth = 9,
        );
        final ratio = (sc['ratio'] ?? 1.0).clamp(0.2, 3.0);
        const n1Turns = 4;
        final n2Turns = (4 * ratio).round().clamp(2, 8);
        for (var i = 0; i < n1Turns; i++) {
          final y = core.top + 10 + i * ((core.height - 20) / n1Turns);
          canvas.drawLine(
            Offset(core.left - 8, y),
            Offset(core.left + 8, y + 4),
            Paint()
              ..color = const Color(0xFFF59E0B)
              ..strokeWidth = 2.8,
          );
        }
        for (var i = 0; i < n2Turns; i++) {
          final y = core.top + 8 + i * ((core.height - 16) / n2Turns);
          canvas.drawLine(
            Offset(core.right - 8, y),
            Offset(core.right + 8, y + 3),
            Paint()
              ..color = const Color(0xFF10B981)
              ..strokeWidth = 2.5,
          );
        }
        final loadGlow = ((sc['i2'] ?? 1.5) / 6.0).clamp(0.2, 1.0);
        canvas.drawCircle(
          Offset(w * 0.84, cy),
          11,
          Paint()..color = const Color(0xFF10B981).withValues(alpha: 0.25 + 0.55 * loadGlow),
        );

      case 'harmonic_oscillator':
      case 'resonance_damping':
        final wallX = w * 0.12;
        final guideY = cy + 16;
        canvas.drawRect(
          Rect.fromLTWH(wallX - 6, cy - 28, 6, 46),
          Paint()..color = const Color(0xFF64748B),
        );
        canvas.drawLine(Offset(wallX - 6, guideY), Offset(w * 0.90, guideY), frameStroke);
        final dispCm = kind == 'harmonic_oscillator'
            ? (sc['xCurCm'] ?? 6.0)
            : (sc['ampCur'] ?? 5.0) * math.cos(sc['phase'] ?? 0.0);
        final massX = (w * 0.54 + dispCm * 2.8).clamp(wallX + 42, w * 0.84);
        final spring = Path()..moveTo(wallX, cy);
        const coils = 10;
        final span = massX - 16 - wallX;
        for (var i = 1; i <= coils; i++) {
          final sx = wallX + (span * i) / (coils + 1);
          final sy = cy + (i.isEven ? -9.0 : 9.0);
          spring.lineTo(sx, sy);
        }
        spring.lineTo(massX - 16, cy);
        canvas.drawPath(
          spring,
          Paint()
            ..color = const Color(0xFF38BDF8)
            ..style = PaintingStyle.stroke
            ..strokeWidth = 2.2,
        );
        canvas.drawRRect(
          RRect.fromRectAndRadius(
            Rect.fromCenter(center: Offset(massX, cy), width: 32, height: 28),
            const Radius.circular(6),
          ),
          Paint()..color = const Color(0xFFF59E0B),
        );

      case 'wave_propagation':
        canvas.drawLine(Offset(18, cy), Offset(w - 18, cy), frameStroke..strokeWidth = 1.2);
        final lambdaM = math.max(0.4, sc['lambda'] ?? 4.0);
        final ampPx = ((sc['ampCm'] ?? 8.0) * 2.2).clamp(6.0, h * 0.38);
        final phase = sc['phase'] ?? 0.0;
        final cycles = (10.0 / lambdaM).clamp(1.0, 5.5);
        final wave = Path();
        for (var i = 0; i <= 48; i++) {
          final frac = i / 48;
          final x = 18 + (w - 36) * frac;
          final y = cy - ampPx * math.sin(phase - frac * cycles * 2 * math.pi);
          if (i == 0) {
            wave.moveTo(x, y);
          } else {
            wave.lineTo(x, y);
          }
        }
        canvas.drawPath(
          wave,
          Paint()
            ..color = const Color(0xFF38BDF8)
            ..style = PaintingStyle.stroke
            ..strokeWidth = 2.6,
        );
        final probeFrac = 0.45;
        final probeX = 18 + (w - 36) * probeFrac;
        final probeY = cy - ampPx * math.sin(phase - probeFrac * cycles * 2 * math.pi);
        canvas.drawCircle(Offset(probeX, probeY), 5.5, Paint()..color = const Color(0xFFF59E0B));

      case 'snell_refraction':
        canvas.drawRect(
          Rect.fromLTRB(0, cy, w, h),
          Paint()..color = const Color(0xFF0EA5E9).withValues(alpha: 0.22),
        );
        canvas.drawLine(Offset(12, cy), Offset(w - 12, cy), frameStroke);
        final ix = w * 0.5;
        _drawDashedLine(canvas, Offset(ix, 12), Offset(ix, h - 12), const Color(0xFF64748B));
        final alphaRad = ((sc['alpha'] ?? 35.0) * math.pi) / 180;
        final gammaRad = ((sc['gamma'] ?? 22.0) * math.pi) / 180;
        final tir = (sc['tir'] ?? 0.0) > 0.5;
        final rayLen = math.min(w * 0.40, h * 0.44);
        final incStart = Offset(
          ix - rayLen * math.sin(alphaRad),
          cy - rayLen * math.cos(alphaRad),
        );
        final reflEnd = Offset(
          ix + rayLen * math.sin(alphaRad),
          cy - rayLen * math.cos(alphaRad),
        );
        _drawArrow(canvas, incStart, Offset(ix, cy), const Color(0xFFF59E0B), 2.8);
        _drawArrow(
          canvas,
          Offset(ix, cy),
          reflEnd,
          const Color(0xFFFB7185).withValues(alpha: tir ? 1.0 : 0.45),
          tir ? 2.8 : 1.6,
        );
        if (!tir) {
          final refrEnd = Offset(
            ix + rayLen * math.sin(gammaRad),
            cy + rayLen * math.cos(gammaRad),
          );
          _drawArrow(canvas, Offset(ix, cy), refrEnd, const Color(0xFF10B981), 2.8);
        }

      case 'spherical_mirror_lab':
        canvas.drawLine(Offset(14, cy), Offset(w - 14, cy), frameStroke);
        final optX = w * 0.64;
        final rVal = sc['R'] ?? 24.0;
        final isPlane = (sc['isPlane'] ?? 0.0) > 0.5;
        final atFocus = (sc['atFocus'] ?? 0.0) > 0.5;
        final isReal = (sc['isReal'] ?? 0.0) > 0.5;
        final bulge = isPlane ? 0.0 : (rVal > 0 ? 11.0 : -11.0);
        final mirror = Path()
          ..moveTo(optX - bulge, cy - 42)
          ..quadraticBezierTo(optX + bulge, cy, optX - bulge, cy + 42);
        canvas.drawPath(
          mirror,
          Paint()
            ..color = const Color(0xFF38BDF8)
            ..style = PaintingStyle.stroke
            ..strokeWidth = 3.0,
        );
        final dCm = (sc['d'] ?? 30.0).clamp(4.0, 60.0);
        final pxPerCm = (w * 0.46) / 60.0;
        final objX = (optX - dCm * pxPerCm).clamp(18.0, optX - 18.0);
        final objH = ((sc['h'] ?? 4.0) * 5.2).clamp(14.0, 34.0);
        final objTip = Offset(objX, cy - objH);
        _drawArrow(canvas, Offset(objX, cy), objTip, const Color(0xFF10B981), 2.8);
        // Two incident rays hitting the mirror
        final hitTop = Offset(optX, objTip.dy);
        final hitVertex = Offset(optX, cy);
        _drawArrow(canvas, objTip, hitTop, const Color(0xFFF59E0B), 1.7);
        _drawArrow(canvas, objTip, hitVertex, const Color(0xFFF59E0B), 1.7);

        if (atFocus) {
          // Parallel reflected beam traveling leftward (x < optX)
          final dySlope = cy - objTip.dy;
          final dxSpan = math.max(16.0, optX - objX);
          final leftEdge = 16.0;
          final yParVertex = (cy + (dySlope / dxSpan) * (optX - leftEdge)).clamp(12.0, h - 12.0);
          final yParTop = (objTip.dy + (dySlope / dxSpan) * (optX - leftEdge)).clamp(12.0, h - 12.0);
          _drawArrow(canvas, hitTop, Offset(leftEdge, yParTop), const Color(0xFF38BDF8), 1.9);
          _drawArrow(canvas, hitVertex, Offset(leftEdge, yParVertex), const Color(0xFF38BDF8), 1.9);
        } else {
          final fCm = sc['f'] ?? 15.0;
          final mag = (sc['mag'] ?? 1.0).clamp(0.2, 2.2);
          final imgX = (optX - fCm * pxPerCm).clamp(16.0, w - 16.0);
          final imgTipY = isReal
              ? (cy + objH * mag).clamp(cy + 8, h - 10)
              : (cy - objH * mag).clamp(10.0, cy - 8);
          final imgTip = Offset(imgX, imgTipY);

          if (isReal) {
            // Converge leftward through real inverted image in front of mirror
            _drawArrow(canvas, hitTop, imgTip, const Color(0xFF38BDF8), 1.9);
            _drawArrow(canvas, hitVertex, imgTip, const Color(0xFF38BDF8), 1.9);
            _drawArrow(canvas, Offset(imgX, cy), imgTip, const Color(0xFFFB7185), 2.5);
          } else {
            // Reflect leftward into x < optX while dashed virtual extensions meet behind mirror at imgTip (imgX > optX)
            final vDx = math.max(8.0, imgX - optX);
            const leftX = 18.0;
            final reflSpan = optX - leftX;
            final yReflTop = (hitTop.dy + ((hitTop.dy - imgTipY) / vDx) * reflSpan)
                .clamp(10.0, h - 10.0);
            final yReflVert = (cy + ((cy - imgTipY) / vDx) * reflSpan)
                .clamp(10.0, h - 10.0);
            _drawArrow(canvas, hitTop, Offset(leftX, yReflTop), const Color(0xFF38BDF8), 1.9);
            _drawArrow(canvas, hitVertex, Offset(leftX, yReflVert), const Color(0xFF38BDF8), 1.9);
            _drawDashedLine(canvas, hitTop, imgTip, const Color(0xFF94A3B8));
            _drawDashedLine(canvas, hitVertex, imgTip, const Color(0xFF94A3B8));
            _drawArrow(
              canvas,
              Offset(imgX, cy),
              imgTip,
              const Color(0xFF38BDF8).withValues(alpha: 0.8),
              2.2,
            );
          }
        }

      case 'thin_lens_optics':
        canvas.drawLine(Offset(14, cy), Offset(w - 14, cy), frameStroke);
        final optX = w * 0.50;
        final fLen = sc['F'] ?? 15.0;
        final isPlate = (sc['isPlate'] ?? 0.0) > 0.5;
        final atFocus = (sc['atFocus'] ?? 0.0) > 0.5;
        final isReal = (sc['isReal'] ?? 0.0) > 0.5;
        if (isPlate) {
          canvas.drawRect(
            Rect.fromCenter(center: Offset(optX, cy), width: 10, height: 82),
            Paint()..color = const Color(0xFF38BDF8).withValues(alpha: 0.35),
          );
        } else if (fLen > 0) {
          canvas.drawOval(
            Rect.fromCenter(center: Offset(optX, cy), width: 12, height: 84),
            Paint()..color = const Color(0xFF38BDF8).withValues(alpha: 0.38),
          );
        } else {
          final concave = Path()
            ..moveTo(optX - 7, cy - 42)
            ..quadraticBezierTo(optX - 2, cy, optX - 7, cy + 42)
            ..lineTo(optX + 7, cy + 42)
            ..quadraticBezierTo(optX + 2, cy, optX + 7, cy - 42)
            ..close();
          canvas.drawPath(
            concave,
            Paint()..color = const Color(0xFF38BDF8).withValues(alpha: 0.38),
          );
        }
        final dCm = (sc['d'] ?? 25.0).clamp(4.0, 60.0);
        final pxPerCm = (w * 0.40) / 60.0;
        final objX = (optX - dCm * pxPerCm).clamp(16.0, optX - 16.0);
        final objH = ((sc['h'] ?? 4.0) * 5.2).clamp(14.0, 34.0);
        final objTip = Offset(objX, cy - objH);
        final hitTop = Offset(optX, objTip.dy);
        final hitCenter = Offset(optX, cy);
        _drawArrow(canvas, Offset(objX, cy), objTip, const Color(0xFF10B981), 2.8);
        _drawArrow(canvas, objTip, hitTop, const Color(0xFFF59E0B), 1.7);
        _drawArrow(canvas, objTip, hitCenter, const Color(0xFFF59E0B), 1.7);

        final rightX = w - 16.0;
        if (isPlate) {
          _drawArrow(canvas, hitTop, Offset(rightX, objTip.dy), const Color(0xFF38BDF8), 1.9);
          final slope = (cy - objTip.dy) / math.max(12.0, optX - objX);
          _drawArrow(
            canvas,
            hitCenter,
            Offset(rightX, (cy + slope * (rightX - optX)).clamp(10.0, h - 10.0)),
            const Color(0xFF38BDF8),
            1.9,
          );
        } else if (atFocus) {
          final slope = (cy - objTip.dy) / math.max(12.0, optX - objX);
          final span = rightX - optX;
          _drawArrow(
            canvas,
            hitTop,
            Offset(rightX, (hitTop.dy + slope * span).clamp(10.0, h - 10.0)),
            const Color(0xFF38BDF8),
            1.9,
          );
          _drawArrow(
            canvas,
            hitCenter,
            Offset(rightX, (cy + slope * span).clamp(10.0, h - 10.0)),
            const Color(0xFF38BDF8),
            1.9,
          );
        } else {
          final fImg = sc['f'] ?? 20.0;
          final mag = (sc['mag'] ?? 1.0).clamp(0.2, 2.2);
          final imgX = (optX + fImg * pxPerCm).clamp(16.0, rightX);
          final imgTipY = isReal
              ? (cy + objH * mag).clamp(cy + 8, h - 10)
              : (cy - objH * mag).clamp(10.0, cy - 8);
          final imgTip = Offset(imgX, imgTipY);
          if (isReal) {
            _drawArrow(canvas, hitTop, imgTip, const Color(0xFF38BDF8), 1.9);
            _drawArrow(canvas, hitCenter, imgTip, const Color(0xFF38BDF8), 1.9);
            _drawArrow(canvas, Offset(imgX, cy), imgTip, const Color(0xFFFB7185), 2.5);
          } else {
            final vDx = math.max(8.0, optX - imgX);
            final span = rightX - optX;
            final yOutTop = (hitTop.dy + ((hitTop.dy - imgTipY) / vDx) * span)
                .clamp(10.0, h - 10.0);
            final yOutCtr = (cy + ((cy - imgTipY) / vDx) * span)
                .clamp(10.0, h - 10.0);
            _drawArrow(canvas, hitTop, Offset(rightX, yOutTop), const Color(0xFF38BDF8), 1.9);
            _drawArrow(canvas, hitCenter, Offset(rightX, yOutCtr), const Color(0xFF38BDF8), 1.9);
            _drawDashedLine(canvas, hitTop, imgTip, const Color(0xFF94A3B8));
            _drawDashedLine(canvas, hitCenter, imgTip, const Color(0xFF94A3B8));
            _drawArrow(
              canvas,
              Offset(imgX, cy),
              imgTip,
              const Color(0xFF38BDF8).withValues(alpha: 0.8),
              2.2,
            );
          }
        }

      case 'double_slit_interference':
        final beamCol = _wavelengthColor(sc['lambdaNm'] ?? 550.0);
        for (var i = 0; i < 4; i++) {
          final wx = w * 0.12 + i * 14;
          canvas.drawLine(
            Offset(wx, cy - 32),
            Offset(wx, cy + 32),
            Paint()
              ..color = beamCol.withValues(alpha: 0.65)
              ..strokeWidth = 2.0,
          );
        }
        final slitX = w * 0.38;
        final barPaint = Paint()
          ..color = const Color(0xFF94A3B8)
          ..strokeWidth = 4.0;
        canvas.drawLine(Offset(slitX, 12), Offset(slitX, cy - 18), barPaint);
        canvas.drawLine(Offset(slitX, cy - 9), Offset(slitX, cy + 9), barPaint);
        canvas.drawLine(Offset(slitX, cy + 18), Offset(slitX, h - 12), barPaint);
        final screenX = w * 0.84;
        canvas.drawLine(Offset(screenX, 14), Offset(screenX, h - 14), frameStroke);
        final spacing = ((sc['fringeMm'] ?? 1.5) * 9.5).clamp(8.0, 26.0);
        for (var m = -3; m <= 3; m++) {
          final fy = cy + m * spacing;
          if (fy > 14 && fy < h - 14) {
            canvas.drawCircle(
              Offset(screenX, fy),
              m == 0 ? 5.5 : 4.2,
              Paint()..color = beamCol.withValues(alpha: (1.0 - m.abs() * 0.16).clamp(0.35, 1.0)),
            );
          }
        }

      case 'polarization_malus':
        final polX = w * 0.36;
        final anaX = w * 0.64;
        final cos2 = (sc['cos2'] ?? 0.5).clamp(0.0, 1.0);
        final thetaRad = ((sc['theta'] ?? 45.0) * math.pi) / 180;
        // Input & intermediate beams
        _drawArrow(canvas, Offset(w * 0.12, cy), Offset(polX - 10, cy), const Color(0xFFF59E0B), 3.6);
        _drawArrow(canvas, Offset(polX + 10, cy), Offset(anaX - 10, cy), const Color(0xFFF59E0B), 2.8);
        // Polarizer (vertical axis)
        canvas.drawOval(
          Rect.fromCenter(center: Offset(polX, cy), width: 18, height: 64),
          Paint()..color = const Color(0xFF38BDF8).withValues(alpha: 0.32),
        );
        canvas.drawLine(
          Offset(polX, cy - 26),
          Offset(polX, cy + 26),
          Paint()
            ..color = const Color(0xFF38BDF8)
            ..strokeWidth = 2.2,
        );
        // Analyzer (rotated by theta)
        canvas.drawOval(
          Rect.fromCenter(center: Offset(anaX, cy), width: 18, height: 64),
          Paint()..color = const Color(0xFF10B981).withValues(alpha: 0.32),
        );
        canvas.drawLine(
          Offset(anaX - 10 * math.sin(thetaRad), cy - 26 * math.cos(thetaRad)),
          Offset(anaX + 10 * math.sin(thetaRad), cy + 26 * math.cos(thetaRad)),
          Paint()
            ..color = const Color(0xFF10B981)
            ..strokeWidth = 2.2,
        );
        if (cos2 > 0.02) {
          _drawArrow(
            canvas,
            Offset(anaX + 10, cy),
            Offset(w * 0.88, cy),
            const Color(0xFFF59E0B).withValues(alpha: 0.20 + 0.80 * cos2),
            1.2 + 2.6 * cos2,
          );
        }

      case 'relativistic_kinematics':
      case 'relativistic_energy':
        final gamma = (sc['gamma'] ?? 1.5).clamp(1.0, 7.0);
        final beta = (sc['beta'] ?? 0.6).clamp(0.0, 0.99);
        final restW = w * 0.56;
        final contW = (restW / gamma).clamp(20.0, restW);
        // Rest reference outline
        final restRect = Rect.fromCenter(center: Offset(w * 0.48, h * 0.32), width: restW, height: 20);
        canvas.drawRRect(
          RRect.fromRectAndRadius(restRect, const Radius.circular(10)),
          Paint()
            ..color = const Color(0xFF64748B)
            ..style = PaintingStyle.stroke
            ..strokeWidth = 1.5,
        );
        // Lorentz-contracted moving craft
        final movRect = Rect.fromCenter(center: Offset(w * 0.48, h * 0.68), width: contW, height: 22);
        canvas.drawRRect(
          RRect.fromRectAndRadius(movRect, const Radius.circular(10)),
          Paint()..color = const Color(0xFF38BDF8),
        );
        if (beta > 0.02) {
          _drawArrow(
            canvas,
            Offset(movRect.right + 4, h * 0.68),
            Offset((movRect.right + 14 + beta * 38).clamp(0, w - 10), h * 0.68),
            const Color(0xFFF59E0B),
            2.5,
          );
        }

      case 'photoelectric_effect':
        final tube = Rect.fromCenter(
          center: Offset(w * 0.52, cy + 4),
          width: w * 0.64,
          height: h * 0.60,
        );
        canvas.drawRRect(RRect.fromRectAndRadius(tube, const Radius.circular(24)), frameStroke);
        // Cathode & Anode plates
        final cathX = tube.left + 18;
        final anodX = tube.right - 18;
        canvas.drawRect(
          Rect.fromCenter(center: Offset(cathX, cy + 4), width: 7, height: tube.height * 0.62),
          Paint()..color = const Color(0xFF94A3B8),
        );
        canvas.drawRect(
          Rect.fromCenter(center: Offset(anodX, cy + 4), width: 6, height: tube.height * 0.52),
          Paint()..color = const Color(0xFFF59E0B),
        );
        final phCol = _wavelengthColor(sc['lambdaNm'] ?? 400.0);
        for (var i = 0; i < 3; i++) {
          _drawArrow(
            canvas,
            Offset(w * 0.12, h * 0.16 + i * 14),
            Offset(cathX - 2, cy - 10 + i * 12),
            phCol,
            2.0,
          );
        }
        if ((sc['emitted'] ?? 0.0) > 0.5) {
          for (var i = 0; i < 4; i++) {
            final prog = ((t * 0.7 + i * 0.25) % 1.0);
            final ex = cathX + 10 + prog * (anodX - cathX - 22);
            final ey = cy - 12 + (i % 3) * 14;
            canvas.drawCircle(Offset(ex, ey), 3.4, Paint()..color = const Color(0xFF38BDF8));
            _drawArrow(canvas, Offset(ex, ey), Offset(ex + 10, ey), const Color(0xFF38BDF8), 1.6);
          }
        }

      case 'bohr_atom_levels':
        final center = Offset(w * 0.46, cy);
        final nLow = (sc['nLow'] ?? 1.0).round().clamp(1, 5);
        final nHigh = (sc['nHigh'] ?? 3.0).round().clamp(2, 6);
        final maxR = math.min(w, h) * 0.42;
        for (var n = 1; n <= 5; n++) {
          final r = 10.0 + ((maxR - 10.0) * n) / 5;
          final active = n == nLow || n == nHigh;
          canvas.drawCircle(
            center,
            r,
            Paint()
              ..color = active ? const Color(0xFF38BDF8) : const Color(0xFF334155)
              ..style = PaintingStyle.stroke
              ..strokeWidth = active ? 2.0 : 1.1,
          );
        }
        canvas.drawCircle(center, 5.5, Paint()..color = const Color(0xFFEF4444));
        final rHigh = 10.0 + ((maxR - 10.0) * math.min(nHigh, 5)) / 5;
        final rLow = 10.0 + ((maxR - 10.0) * nLow) / 5;
        final eHighPos = Offset(center.dx + rHigh, center.dy);
        final eLowPos = Offset(center.dx + rLow, center.dy);
        canvas.drawCircle(eHighPos, 4.2, Paint()..color = const Color(0xFFF59E0B));
        _drawArrow(canvas, eHighPos, eLowPos, const Color(0xFF10B981), 2.2);
        final phCol = _wavelengthColor(sc['lambdaNm'] ?? 486.0);
        _drawArrow(
          canvas,
          Offset(eHighPos.dx + 4, center.dy - 6),
          Offset(w * 0.88, center.dy - 24),
          phCol,
          2.4,
        );

      case 'radioactive_decay':
        final box = Rect.fromCenter(
          center: Offset(w * 0.5, cy),
          width: w * 0.72,
          height: h * 0.72,
        );
        canvas.drawRRect(RRect.fromRectAndRadius(box, const Radius.circular(10)), frameStroke);
        final aliveCount = (((sc['pct'] ?? 50.0) / 100.0) * 50).round().clamp(0, 50);
        const cols = 10;
        const rows = 5;
        final cellW = (box.width - 20) / cols;
        final cellH = (box.height - 16) / rows;
        var idx = 0;
        for (var r = 0; r < rows; r++) {
          for (var col = 0; col < cols; col++) {
            final nx = box.left + 10 + cellW * (col + 0.5);
            final ny = box.top + 8 + cellH * (r + 0.5);
            final alive = idx < aliveCount;
            canvas.drawCircle(
              Offset(nx, ny),
              alive ? 4.4 : 3.2,
              Paint()..color = alive ? const Color(0xFF10B981) : const Color(0xFF475569),
            );
            idx++;
          }
        }

      case 'nuclear_fission_fusion':
        final core = Rect.fromCenter(
          center: Offset(w * 0.5, cy + 4),
          width: w * 0.62,
          height: h * 0.66,
        );
        canvas.drawRRect(RRect.fromRectAndRadius(core, const Radius.circular(12)), frameStroke);
        final rodDrop = ((sc['rodPct'] ?? 50.0) / 100.0) * (core.height * 0.58);
        for (var i = 0; i < 3; i++) {
          final fx = core.left + 26 + i * ((core.width - 52) / 2);
          canvas.drawRect(
            Rect.fromLTWH(fx - 5, core.top + 18, 10, core.height - 28),
            Paint()..color = const Color(0xFF10B981),
          );
          canvas.drawRect(
            Rect.fromLTWH(fx + 10, core.top - 6, 6, 16 + rodDrop),
            Paint()..color = const Color(0xFFF59E0B),
          );
        }
        final kFactor = (sc['kFactor'] ?? 1.0).clamp(0.5, 1.4);
        final nDots = (3 + ((kFactor - 0.6) * 12)).round().clamp(2, 14);
        for (var i = 0; i < nDots; i++) {
          final nx = core.left + 16 + ((i * 29 + (t * 25).round()) % (core.width - 32).toInt());
          final ny = core.top + 22 + ((i * 17 + (t * 19).round()) % (core.height - 36).toInt());
          canvas.drawCircle(
            Offset(nx.toDouble(), ny.toDouble()),
            2.8,
            Paint()..color = const Color(0xFF38BDF8),
          );
        }
    }

    canvas.restore();
  }

  @override
  bool shouldRepaint(covariant _PhysicsApparatusPainter oldDelegate) =>
      oldDelegate.output != output;
}

class PhysicsVisualDiagramWidget extends StatefulWidget {
  const PhysicsVisualDiagramWidget({required this.visual, super.key});

  final PhysicsLessonVisual visual;

  @override
  State<PhysicsVisualDiagramWidget> createState() =>
      _PhysicsVisualDiagramWidgetState();
}

class _PhysicsVisualDiagramWidgetState
    extends State<PhysicsVisualDiagramWidget> {
  int _activeIndex = 0;

  @override
  void didUpdateWidget(covariant PhysicsVisualDiagramWidget oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.visual.title != widget.visual.title) {
      _activeIndex = 0;
    }
  }

  @override
  Widget build(BuildContext context) {
    final c = AppSemanticColors.of(context);
    final s = AppStrings.resolve(context);
    final visual = widget.visual;
    final preview = evaluatePhysicsSimulationDart(visual.simKind, const {});
    final callouts = visual.callouts;
    final safeIndex = callouts.isEmpty
        ? 0
        : _activeIndex.clamp(0, callouts.length - 1);

    return Semantics(
      container: true,
      label: visual.altText,
      child: Container(
        decoration: BoxDecoration(
          color: c.paper,
          borderRadius: BorderRadius.circular(18),
          border: Border.all(color: c.hairline),
        ),
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
              decoration: BoxDecoration(
                color: c.brandSoft,
                borderRadius: BorderRadius.circular(999),
              ),
              child: Text(
                s.pick(
                  uz: 'FIZIK MODEL VA DIAGRAMMA',
                  ru: 'ФИЗИЧЕСКАЯ МОДЕЛЬ И ДИАГРАММА',
                  en: 'PHYSICS MODEL & DIAGRAM',
                ),
                style: AppTypography.ui(
                  fontSize: 11,
                  fontWeight: FontWeight.w700,
                  color: c.brandStrong,
                ),
              ),
            ),
            const SizedBox(height: 10),
            Text(
              visual.title,
              style: AppTypography.ui(
                fontSize: 16,
                fontWeight: FontWeight.w800,
                color: c.ink,
              ),
            ),
            const SizedBox(height: 12),
            SizedBox(
              key: const ValueKey('physics_visual_apparatus_canvas'),
              height: 132,
              width: double.infinity,
              child: CustomPaint(
                painter: _PhysicsApparatusPainter(output: preview),
              ),
            ),
            const SizedBox(height: 10),
            SizedBox(
              height: 140,
              width: double.infinity,
              child: CustomPaint(
                painter: _PhysicsGraphPainter(
                  graph: preview.graph,
                  primaryColor: c.brand,
                  secondaryColor: c.success,
                  gridColor: c.hairline.withValues(alpha: 0.5),
                  axisColor: c.hairline,
                ),
              ),
            ),
            const SizedBox(height: 8),
            SizedBox(
              width: double.infinity,
              child: Wrap(
                alignment: WrapAlignment.spaceBetween,
                crossAxisAlignment: WrapCrossAlignment.center,
                spacing: 8,
                runSpacing: 4,
                children: [
                  Text(
                    '${preview.graph.yLabel} vs ${preview.graph.xLabel}',
                    style: AppTypography.ui(
                      fontSize: 12,
                      fontWeight: FontWeight.w700,
                      color: c.slatefine,
                    ),
                  ),
                  Text(
                    preview.graph.activeLabel,
                    style: AppTypography.ui(
                      fontSize: 12,
                      fontWeight: FontWeight.w800,
                      color: c.brandStrong,
                    ),
                  ),
                ],
              ),
            ),
            if (callouts.isNotEmpty) ...[
              const SizedBox(height: 12),
              Wrap(
                spacing: 8,
                runSpacing: 8,
                children: [
                  for (final (idx, item) in callouts.indexed)
                    ChoiceChip(
                      label: Text(item.symbol),
                      selected: idx == safeIndex,
                      onSelected: (_) => setState(() => _activeIndex = idx),
                    ),
                ],
              ),
              const SizedBox(height: 10),
              Container(
                width: double.infinity,
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(
                  color: c.subtle,
                  borderRadius: BorderRadius.circular(12),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      '${callouts[safeIndex].symbol} — ${callouts[safeIndex].label}',
                      style: AppTypography.ui(
                        fontSize: 13,
                        fontWeight: FontWeight.w800,
                        color: c.ink,
                      ),
                    ),
                    if ((callouts[safeIndex].valueHint ?? '').isNotEmpty) ...[
                      const SizedBox(height: 4),
                      Text(
                        callouts[safeIndex].valueHint!,
                        style: AppTypography.ui(
                          fontSize: 12,
                          color: c.slatefine,
                        ),
                      ),
                    ],
                  ],
                ),
              ),
            ],
            const SizedBox(height: 10),
            Text(
              visual.caption,
              style: AppTypography.ui(
                fontSize: 13,
                height: 1.45,
                color: c.slatefine,
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class PhysicsVirtualLabWidget extends StatefulWidget {
  const PhysicsVirtualLabWidget({
    required this.lab,
    required this.completed,
    required this.onCompleted,
    required this.onReset,
    super.key,
  });

  final PhysicsLessonLab lab;
  final bool completed;
  final VoidCallback onCompleted;
  final VoidCallback onReset;

  @override
  State<PhysicsVirtualLabWidget> createState() =>
      _PhysicsVirtualLabWidgetState();
}

class _PhysicsVirtualLabWidgetState extends State<PhysicsVirtualLabWidget> {
  late Map<String, double> _params;
  int? _selectedPrediction;
  bool _hasInteracted = false;
  double _timeSeconds = 0;
  bool _playing = false;
  Timer? _timer;
  final List<({String inputs, String outputs})> _trials = [];

  @override
  void initState() {
    super.initState();
    _params = getDefaultPhysicsParamsDart(widget.lab.simKind);
  }

  @override
  void didUpdateWidget(covariant PhysicsVirtualLabWidget oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.lab.simKind != widget.lab.simKind ||
        oldWidget.lab.title != widget.lab.title) {
      _stopTimer();
      _params = getDefaultPhysicsParamsDart(widget.lab.simKind);
      _selectedPrediction = null;
      _hasInteracted = false;
      _timeSeconds = 0;
      _trials.clear();
    }
  }

  @override
  void dispose() {
    _stopTimer();
    super.dispose();
  }

  void _stopTimer() {
    _timer?.cancel();
    _timer = null;
    _playing = false;
  }

  void _togglePlay() {
    if (_playing) {
      setState(_stopTimer);
      return;
    }
    setState(() {
      _playing = true;
      _hasInteracted = true;
    });
    _timer = Timer.periodic(const Duration(milliseconds: 150), (_) {
      if (!mounted) return;
      setState(() {
        _timeSeconds = (_timeSeconds + 0.15) % 60;
      });
    });
  }

  void _stepForward() {
    setState(() {
      _hasInteracted = true;
      _timeSeconds = (_timeSeconds + 0.5) % 60;
    });
  }

  void _resetAll() {
    _stopTimer();
    setState(() {
      _params = getDefaultPhysicsParamsDart(widget.lab.simKind);
      _selectedPrediction = null;
      _hasInteracted = false;
      _timeSeconds = 0;
      _trials.clear();
    });
    widget.onReset();
  }

  void _recordTrial(
    List<PhysicsSliderSpecDart> sliders,
    PhysicsSimulationOutputDart output,
  ) {
    final inputs = sliders
        .map((s) => '${s.symbol}=${_fmt(_params[s.id] ?? s.defaultValue, 2)}${s.unit.isEmpty ? '' : ' ${s.unit}'}')
        .join(', ');
    final outputs = output.readouts
        .take(2)
        .map((r) => '${r.symbol}=${r.value}${r.unit.isEmpty ? '' : ' ${r.unit}'}')
        .join(', ');
    setState(() {
      _hasInteracted = true;
      _trials.add((inputs: inputs, outputs: outputs));
    });
  }

  @override
  Widget build(BuildContext context) {
    final c = AppSemanticColors.of(context);
    final s = AppStrings.resolve(context);
    final labTone = AppColors.subject('turkish', isDark: c.isDark);
    final lab = widget.lab;
    final sliders = getPhysicsSliders(lab.simKind);
    final output = evaluatePhysicsSimulationDart(
      lab.simKind,
      _params,
      timeSeconds: _timeSeconds,
    );
    final isSafeHome = lab.safetyLevel == 'safe_home';
    final hasExperimented = _hasInteracted || _trials.isNotEmpty;
    final canConfirm =
        widget.completed || (_selectedPrediction != null && hasExperimented);

    return Container(
      decoration: BoxDecoration(
        color: c.paper,
        borderRadius: BorderRadius.circular(20),
        border: Border.all(color: c.hairline),
      ),
      padding: const EdgeInsets.all(16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Wrap(
            spacing: 8,
            runSpacing: 8,
            crossAxisAlignment: WrapCrossAlignment.center,
            children: [
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                decoration: BoxDecoration(
                  color: labTone.softBg,
                  borderRadius: BorderRadius.circular(999),
                ),
                child: Text(
                  s.pick(
                    uz: 'VIRTUAL LABORATORIYA',
                    ru: 'ВИРТУАЛЬНАЯ ЛАБОРАТОРИЯ',
                    en: 'VIRTUAL LAB',
                  ),
                  style: AppTypography.ui(
                    fontSize: 11,
                    fontWeight: FontWeight.w800,
                    color: labTone.accent,
                  ),
                ),
              ),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                decoration: BoxDecoration(
                  color: isSafeHome ? c.successSoft : c.warningSoft,
                  borderRadius: BorderRadius.circular(999),
                ),
                child: Text(
                  isSafeHome
                      ? s.pick(
                          uz: 'Uyda xavfsiz tajriba',
                          ru: 'Безопасный опыт дома',
                          en: 'Safe home experiment',
                        )
                      : s.pick(
                          uz: 'Faqat virtual stend',
                          ru: 'Только виртуальный стенд',
                          en: 'Virtual bench only',
                        ),
                  style: AppTypography.ui(
                    fontSize: 11,
                    fontWeight: FontWeight.w700,
                    color: isSafeHome ? c.successText : c.warningText,
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 10),
          Text(
            lab.title,
            style: AppTypography.ui(
              fontSize: 17,
              fontWeight: FontWeight.w800,
              color: c.ink,
            ),
          ),
          const SizedBox(height: 6),
          Text(
            lab.goal,
            style: AppTypography.ui(
              fontSize: 13,
              height: 1.45,
              color: c.slatefine,
            ),
          ),
          if (lab.formulaLatex.trim().isNotEmpty) ...[
            const SizedBox(height: 10),
            Container(
              key: const ValueKey('physics_lab_formula_panel'),
              width: double.infinity,
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
              decoration: BoxDecoration(
                color: c.brandSoft,
                borderRadius: BorderRadius.circular(12),
                border: Border.all(
                  color: c.brand.withValues(alpha: 0.3),
                ),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    s.pick(
                      uz: 'Matematik model',
                      ru: 'Математическая модель',
                      en: 'Mathematical model',
                    ),
                    style: AppTypography.ui(
                      fontSize: 11,
                      fontWeight: FontWeight.w800,
                      color: c.brandStrong,
                    ),
                  ),
                  const SizedBox(height: 4),
                  MathText(
                    lab.formulaLatex,
                    displayOnly: true,
                    style: AppTypography.mono(
                      fontSize: 14,
                      fontWeight: FontWeight.w700,
                      color: c.ink,
                    ),
                  ),
                ],
              ),
            ),
          ],
          if (lab.instructions.isNotEmpty) ...[
            const SizedBox(height: 10),
            Container(
              key: const ValueKey('physics_lab_instructions_panel'),
              width: double.infinity,
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                color: c.subtle,
                borderRadius: BorderRadius.circular(12),
                border: Border.all(color: c.hairline),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    s.pick(
                      uz: 'Tajriba bosqiçlari',
                      ru: 'Шаги эксперимента',
                      en: 'Experiment steps',
                    ),
                    style: AppTypography.ui(
                      fontSize: 12,
                      fontWeight: FontWeight.w800,
                      color: c.ink,
                    ),
                  ),
                  const SizedBox(height: 6),
                  for (final (stepIdx, instruction) in lab.instructions.indexed)
                    Padding(
                      padding: const EdgeInsets.only(bottom: 4),
                      child: MathText(
                        '${stepIdx + 1}. $instruction',
                        style: AppTypography.ui(
                          fontSize: 12,
                          height: 1.38,
                          color: c.graphite,
                        ),
                      ),
                    ),
                ],
              ),
            ),
          ],
          const SizedBox(height: 14),
          // 1. PREDICT
          Container(
            width: double.infinity,
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(
              color: c.subtle,
              borderRadius: BorderRadius.circular(14),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  s.pick(
                    uz: '1. Gipoteza (PREDICT)',
                    ru: '1. Гипотеза (PREDICT)',
                    en: '1. Prediction (PREDICT)',
                  ),
                  style: AppTypography.ui(
                    fontSize: 13,
                    fontWeight: FontWeight.w800,
                    color: c.brandStrong,
                  ),
                ),
                const SizedBox(height: 6),
                MathText(
                  lab.predictionPrompt,
                  style: AppTypography.ui(
                    fontSize: 13,
                    height: 1.4,
                    fontWeight: FontWeight.w600,
                    color: c.ink,
                  ),
                ),
                const SizedBox(height: 8),
                for (final (idx, opt) in lab.predictionOptions.indexed)
                  Padding(
                    padding: const EdgeInsets.only(bottom: 6),
                    child: InkWell(
                      key: ValueKey('physics_prediction_$idx'),
                      borderRadius: BorderRadius.circular(10),
                      onTap: () => setState(() => _selectedPrediction = idx),
                      child: Container(
                        width: double.infinity,
                        padding: const EdgeInsets.symmetric(
                          horizontal: 12,
                          vertical: 10,
                        ),
                        decoration: BoxDecoration(
                          color: _selectedPrediction == idx
                              ? c.brandSoft
                              : c.paper,
                          borderRadius: BorderRadius.circular(10),
                          border: Border.all(
                            color: _selectedPrediction == idx
                                ? c.brand
                                : c.hairline,
                          ),
                        ),
                        child: MathText(
                          opt,
                          style: AppTypography.ui(
                            fontSize: 13,
                            fontWeight: _selectedPrediction == idx
                                ? FontWeight.w700
                                : FontWeight.w500,
                            color: c.ink,
                          ),
                        ),
                      ),
                    ),
                  ),
                if (_selectedPrediction != null) ...[
                  const SizedBox(height: 6),
                  MathText(
                    _selectedPrediction == lab.correctPredictionIndex
                        ? s.pick(
                            uz: 'Gipoteza töğri! ${lab.predictionExplanation}',
                            ru: 'Гипотеза верна! ${lab.predictionExplanation}',
                            en: 'Correct prediction! ${lab.predictionExplanation}',
                          )
                        : s.pick(
                            uz: 'Tajribada tekşiramiz: ${lab.predictionExplanation}',
                            ru: 'Проверим в эксперименте: ${lab.predictionExplanation}',
                            en: 'Let’s test in the lab: ${lab.predictionExplanation}',
                          ),
                    style: AppTypography.ui(
                      fontSize: 12,
                      height: 1.4,
                      fontWeight: FontWeight.w600,
                      color: _selectedPrediction == lab.correctPredictionIndex
                          ? c.successText
                          : c.brandStrong,
                    ),
                  ),
                ],
              ],
            ),
          ),
          const SizedBox(height: 14),
          // 2. CONTROLS & SLIDERS
          Text(
            s.pick(
              uz: '2. Parametrlarni boşqariş (EXPERIMENT)',
              ru: '2. Управление параметрами (EXPERIMENT)',
              en: '2. Control parameters (EXPERIMENT)',
            ),
            style: AppTypography.ui(
              fontSize: 13,
              fontWeight: FontWeight.w800,
              color: c.ink,
            ),
          ),
          const SizedBox(height: 8),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              OutlinedButton.icon(
                key: const ValueKey('physics_lab_play_button'),
                onPressed: _togglePlay,
                icon: Icon(
                  _playing ? Icons.pause_rounded : Icons.play_arrow_rounded,
                  size: 18,
                ),
                label: Text(
                  _playing
                      ? s.pick(uz: 'Töxtatiş', ru: 'Пауза', en: 'Pause')
                      : s.pick(
                          uz: 'Jonlantiriş',
                          ru: 'Запустить',
                          en: 'Simulate',
                        ),
                ),
              ),
              OutlinedButton(
                key: const ValueKey('physics_lab_step_button'),
                onPressed: _stepForward,
                child: const Text('+0,5 s'),
              ),
              OutlinedButton(
                key: const ValueKey('physics_lab_reset_button'),
                onPressed: _resetAll,
                child: Text(
                  s.pick(uz: 'Tiklaş', ru: 'Сбросить', en: 'Reset'),
                ),
              ),
            ],
          ),
          const SizedBox(height: 10),
          for (final spec in sliders) ...[
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Flexible(
                  child: Text(
                    '${spec.label} (${spec.symbol})',
                    style: AppTypography.ui(
                      fontSize: 13,
                      fontWeight: FontWeight.w700,
                      color: c.ink,
                    ),
                  ),
                ),
                Text(
                  '${_fmt(_params[spec.id] ?? spec.defaultValue, 2)}${spec.unit.isEmpty ? '' : ' ${spec.unit}'}',
                  style: AppTypography.ui(
                    fontSize: 13,
                    fontWeight: FontWeight.w800,
                    color: c.brandStrong,
                  ),
                ),
              ],
            ),
            Slider(
              key: ValueKey('physics_slider_${spec.id}'),
              min: spec.min,
              max: spec.max,
              divisions: spec.divisions,
              value: (_params[spec.id] ?? spec.defaultValue).clamp(
                spec.min,
                spec.max,
              ),
              onChanged: (next) {
                setState(() {
                  _hasInteracted = true;
                  _params[spec.id] = next;
                });
              },
            ),
          ],
          const SizedBox(height: 8),
          SizedBox(
            key: const ValueKey('physics_lab_apparatus_canvas'),
            height: 138,
            width: double.infinity,
            child: CustomPaint(
              painter: _PhysicsApparatusPainter(output: output),
            ),
          ),
          const SizedBox(height: 10),
          // 3. LIVE READOUTS & DYNAMIC GRAPH
          Text(
            s.pick(
              uz: '3. Jonli SI körsatkiçlar va grafik (VISUALIZE)',
              ru: '3. Живые показания СИ и график (VISUALIZE)',
              en: '3. Live SI readouts & graph (VISUALIZE)',
            ),
            style: AppTypography.ui(
              fontSize: 13,
              fontWeight: FontWeight.w800,
              color: c.ink,
            ),
          ),
          const SizedBox(height: 8),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              for (final ro in output.readouts)
                Container(
                  constraints: const BoxConstraints(minWidth: 112),
                  padding: const EdgeInsets.symmetric(
                    horizontal: 10,
                    vertical: 8,
                  ),
                  decoration: BoxDecoration(
                    color: ro.highlight ? c.brandSoft : c.subtle,
                    borderRadius: BorderRadius.circular(12),
                    border: Border.all(
                      color: ro.highlight
                          ? c.brand.withValues(alpha: 0.45)
                          : c.hairline,
                    ),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Text(
                        ro.label,
                        style: AppTypography.ui(
                          fontSize: 11,
                          color: c.slatefine,
                        ),
                      ),
                      const SizedBox(height: 2),
                      Text(
                        '${ro.symbol} = ${ro.value}${ro.unit.isEmpty ? '' : ' ${ro.unit}'}',
                        style: AppTypography.ui(
                          fontSize: 13,
                          fontWeight: FontWeight.w800,
                          color: c.ink,
                        ),
                      ),
                    ],
                  ),
                ),
            ],
          ),
          const SizedBox(height: 12),
          Container(
            width: double.infinity,
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(
              color: c.subtle,
              borderRadius: BorderRadius.circular(14),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  output.graph.title,
                  style: AppTypography.ui(
                    fontSize: 13,
                    fontWeight: FontWeight.w800,
                    color: c.ink,
                  ),
                ),
                const SizedBox(height: 8),
                SizedBox(
                  height: 165,
                  width: double.infinity,
                  child: CustomPaint(
                    painter: _PhysicsGraphPainter(
                      graph: output.graph,
                      primaryColor: c.brand,
                      secondaryColor: c.success,
                      gridColor: c.hairline.withValues(alpha: 0.6),
                      axisColor: c.hairline,
                    ),
                  ),
                ),
                const SizedBox(height: 6),
                SizedBox(
                  width: double.infinity,
                  child: Wrap(
                    alignment: WrapAlignment.spaceBetween,
                    crossAxisAlignment: WrapCrossAlignment.center,
                    spacing: 8,
                    runSpacing: 4,
                    children: [
                      Text(
                        'X: ${output.graph.xLabel} · Y: ${output.graph.yLabel}',
                        style: AppTypography.ui(
                          fontSize: 11,
                          color: c.slatefine,
                        ),
                      ),
                      Text(
                        output.graph.activeLabel,
                        style: AppTypography.ui(
                          fontSize: 12,
                          fontWeight: FontWeight.w800,
                          color: c.brandStrong,
                        ),
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 6),
                Text(
                  output.statusText,
                  style: AppTypography.ui(
                    fontSize: 12,
                    fontWeight: FontWeight.w600,
                    color: c.ink,
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 12),
          // 4. EXPERIMENT TABLE
          Wrap(
            alignment: WrapAlignment.spaceBetween,
            crossAxisAlignment: WrapCrossAlignment.center,
            spacing: 8,
            runSpacing: 4,
            children: [
              Text(
                s.pick(
                  uz: 'Tajriba jadvali (${_trials.length} ta ölçov)',
                  ru: 'Таблица измерений (${_trials.length})',
                  en: 'Experiment log (${_trials.length} trials)',
                ),
                style: AppTypography.ui(
                  fontSize: 13,
                  fontWeight: FontWeight.w800,
                  color: c.ink,
                ),
              ),
              TextButton.icon(
                key: const ValueKey('physics_lab_record_button'),
                onPressed: () => _recordTrial(sliders, output),
                icon: const Icon(Icons.add_chart_rounded, size: 18),
                label: Text(
                  s.pick(
                    uz: 'Ölçovni yoziş',
                    ru: 'Записать измерение',
                    en: 'Record trial',
                  ),
                ),
              ),
            ],
          ),
          if (_trials.isNotEmpty)
            Container(
              width: double.infinity,
              padding: const EdgeInsets.all(10),
              decoration: BoxDecoration(
                color: c.subtle,
                borderRadius: BorderRadius.circular(12),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  for (final (idx, row) in _trials.indexed)
                    Padding(
                      padding: const EdgeInsets.symmetric(vertical: 3),
                      child: Text(
                        '#${idx + 1}: ${row.inputs} → ${row.outputs}',
                        style: AppTypography.ui(fontSize: 12, color: c.ink),
                      ),
                    ),
                ],
              ),
            ),
          if (lab.safetyNote.isNotEmpty) ...[
            const SizedBox(height: 10),
            Text(
              s.pick(
                uz: 'Xavfsizlik eslatmasi: ${lab.safetyNote}',
                ru: 'Памятка по безопасности: ${lab.safetyNote}',
                en: 'Safety note: ${lab.safetyNote}',
              ),
              style: AppTypography.ui(
                fontSize: 12,
                height: 1.4,
                color: c.slatefine,
              ),
            ),
          ],
          const SizedBox(height: 12),
          Container(
            width: double.infinity,
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(
              color: c.successSoft,
              borderRadius: BorderRadius.circular(12),
            ),
            child: MathText(
              s.pick(
                uz: 'Xulosa: ${lab.conclusion}',
                ru: 'Вывод: ${lab.conclusion}',
                en: 'Takeaway: ${lab.conclusion}',
              ),
              style: AppTypography.ui(
                fontSize: 13,
                height: 1.4,
                fontWeight: FontWeight.w600,
                color: c.ink,
              ),
            ),
          ),
          const SizedBox(height: 12),
          AppButton(
            key: const ValueKey('physics_lab_complete_button'),
            text: widget.completed
                ? s.pick(
                    uz: 'Virtual tajriba tasdiqlandi ✓',
                    ru: 'Виртуальный опыт подтверждён ✓',
                    en: 'Virtual lab confirmed ✓',
                  )
                : _selectedPrediction == null
                ? s.pick(
                    uz: 'Avval yuqoridagi gipotezani tanlang',
                    ru: 'Сначала выберите гипотезу выше',
                    en: 'Select a prediction above first',
                  )
                : !hasExperimented
                ? s.pick(
                    uz: 'Slayder yoki jonlantiriş orqali tajriba ötkazing',
                    ru: 'Проведите опыт с помощью ползунка или запуска',
                    en: 'Run the simulation or adjust a slider first',
                  )
                : s.pick(
                    uz: 'Tajriba xulosasini tasdiqlaş',
                    ru: 'Подтвердить вывод эксперимента',
                    en: 'Confirm lab takeaway',
                  ),
            isFullWidth: true,
            onPressed: canConfirm ? widget.onCompleted : null,
          ),
        ],
      ),
    );
  }
}
