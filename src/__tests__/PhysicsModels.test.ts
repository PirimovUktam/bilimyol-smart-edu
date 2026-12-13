import { describe, expect, it } from 'vitest';
import type { PhysicsSimKind } from '@/domain/entities/Lesson';
import {
  ALL_PHYSICS_SIM_KINDS,
  evaluatePhysicsSimulation,
  getDefaultPhysicsParams,
  getDefaultSliders,
  wavelengthNmToHex,
} from '@/features/lesson/physicsModels';

describe('Physics Simulation Mathematical Engine (All 42 Virtual Labs)', () => {
  it('registers all 42 distinct simulation kinds with valid slider bounds and non-NaN readouts/graphs', () => {
    expect(ALL_PHYSICS_SIM_KINDS).toHaveLength(42);
    expect(new Set(ALL_PHYSICS_SIM_KINDS).size).toBe(42);

    for (const kind of ALL_PHYSICS_SIM_KINDS) {
      const sliders = getDefaultSliders(kind);
      expect(sliders.length).toBeGreaterThanOrEqual(2);
      for (const s of sliders) {
        expect(s.min).toBeLessThan(s.max);
        expect(s.step).toBeGreaterThan(0);
        expect(s.defaultValue).toBeGreaterThanOrEqual(s.min);
        expect(s.defaultValue).toBeLessThanOrEqual(s.max);
      }

      const defaults = getDefaultPhysicsParams(kind);
      for (const t of [0, 1.25, 3.5]) {
        const res = evaluatePhysicsSimulation(kind, defaults, t);
        expect(res.readouts.length).toBeGreaterThanOrEqual(3);
        for (const r of res.readouts) {
          expect(Number.isFinite(r.rawValue), `${kind} readout ${r.symbol} NaN at t=${t}`).toBe(true);
          expect(r.value.length).toBeGreaterThan(0);
        }
        expect(res.graph.points.length).toBeGreaterThanOrEqual(8);
        for (const pt of res.graph.points) {
          expect(Number.isFinite(pt.x), `${kind} graph x NaN`).toBe(true);
          expect(Number.isFinite(pt.y), `${kind} graph y NaN`).toBe(true);
        }
        expect(Number.isFinite(res.graph.activePoint.x)).toBe(true);
        expect(Number.isFinite(res.graph.activePoint.y)).toBe(true);
      }
    }
  });

  it('verifies vector addition resultant at 0°, 90°, and 180°', () => {
    const parallel = evaluatePhysicsSimulation('vector_addition', { a: 6, b: 8, theta: 0 }, 0);
    expect(parallel.readouts.find((r) => r.symbol === 'R')?.rawValue).toBeCloseTo(14, 5);

    const orthogonal = evaluatePhysicsSimulation('vector_addition', { a: 6, b: 8, theta: 90 }, 0);
    expect(orthogonal.readouts.find((r) => r.symbol === 'R')?.rawValue).toBeCloseTo(10, 5);

    const opposite = evaluatePhysicsSimulation('vector_addition', { a: 6, b: 8, theta: 180 }, 0);
    expect(opposite.readouts.find((r) => r.symbol === 'R')?.rawValue).toBeCloseTo(2, 5);
  });

  it('verifies Newton dynamics static friction threshold vs kinetic acceleration', () => {
    // m = 5 kg, mu = 0.4, g = 10 => f_max = 20 N
    const stuck = evaluatePhysicsSimulation('newton_dynamics', { F: 15, m: 5, mu: 0.4 }, 1);
    expect(stuck.readouts.find((r) => r.symbol === 'a')?.rawValue).toBeCloseTo(0, 6);
    expect(stuck.readouts.find((r) => r.symbol === 'f')?.rawValue).toBeCloseTo(15, 6);

    const moving = evaluatePhysicsSimulation('newton_dynamics', { F: 35, m: 5, mu: 0.4 }, 1);
    // (35 - 20) / 5 = 3 m/s^2
    expect(moving.readouts.find((r) => r.symbol === 'a')?.rawValue).toBeCloseTo(3, 6);
    expect(moving.readouts.find((r) => r.symbol === 'f')?.rawValue).toBeCloseTo(20, 6);
  });

  it('verifies projectile motion range and max height at 30° and 45° with g = 10 m/s²', () => {
    // v0 = 20 m/s, alpha = 30 deg, g = 10 => H = 400*0.25/20 = 5 m, t = 2 s, L = 400*sin60/10 = 20*sqrt(3)
    const p30 = evaluatePhysicsSimulation('projectile_freefall', { v0: 20, alpha: 30, g: 10 }, 1);
    expect(p30.readouts.find((r) => r.symbol === 'H_max')?.rawValue).toBeCloseTo(5, 4);
    expect(p30.readouts.find((r) => r.symbol === 't_uch')?.rawValue).toBeCloseTo(2, 4);
    expect(p30.readouts.find((r) => r.symbol === 'L')?.rawValue).toBeCloseTo(20 * Math.sqrt(3), 3);

    const p45 = evaluatePhysicsSimulation('projectile_freefall', { v0: 20, alpha: 45, g: 10 }, 1);
    expect(p45.readouts.find((r) => r.symbol === 'L')?.rawValue).toBeCloseTo(40, 4);
  });

  it('verifies strict conservation of momentum in both elastic (e=1) and inelastic (e=0) 1D collisions', () => {
    for (const e of [0, 0.5, 1]) {
      const res = evaluatePhysicsSimulation('momentum_collisions', { m1: 4, m2: 2, e }, 2);
      const pBefore = res.readouts.find((r) => r.symbol === 'p_0')!.rawValue;
      const pAfter = res.readouts.find((r) => r.symbol === 'p_1')!.rawValue;
      expect(pAfter).toBeCloseTo(pBefore, 6);
      const dEk = res.readouts.find((r) => r.symbol === 'ΔE_k')!.rawValue;
      if (e === 1) {
        expect(dEk).toBeCloseTo(0, 5);
      } else {
        expect(dEk).toBeGreaterThan(0);
      }
    }
  });

  it('verifies Archimedes buoyancy floating vs sinking equilibrium', () => {
    // Wood 600 kg/m^3 in water 1000 kg/m^3, V = 4 L => floats 60% submerged, apparent weight 0 N
    const floating = evaluatePhysicsSimulation('buoyancy_archimedes', { rhoObj: 600, rhoFluid: 1000, volumeL: 4 }, 1);
    expect(floating.readouts.find((r) => r.symbol === 'η_bot')?.rawValue).toBeCloseTo(60, 4);
    expect(floating.readouts.find((r) => r.symbol === 'P_suv')?.rawValue).toBeCloseTo(0, 5);

    // Aluminum 2700 kg/m^3 in water 1000 kg/m^3, V = 2 L (0.002 m^3) => F_g = 54 N, F_A = 20 N, P_suv = 34 N
    const sinking = evaluatePhysicsSimulation('buoyancy_archimedes', { rhoObj: 2700, rhoFluid: 1000, volumeL: 2 }, 1);
    expect(sinking.readouts.find((r) => r.symbol === 'F_A')?.rawValue).toBeCloseTo(20, 4);
    expect(sinking.readouts.find((r) => r.symbol === 'P_suv')?.rawValue).toBeCloseTo(34, 4);
  });

  it('verifies complete-circuit Ohm law and Carnot heat engine efficiency', () => {
    // E = 12 V, R = 4 Ohm, r = 2 Ohm => I = 2 A, U = 8 V, P = 16 W
    const ohm = evaluatePhysicsSimulation('ohm_circuit_lab', { emf: 12, R: 4, r: 2 }, 0.5);
    expect(ohm.readouts.find((r) => r.symbol === 'I')?.rawValue).toBeCloseTo(2, 5);
    expect(ohm.readouts.find((r) => r.symbol === 'U')?.rawValue).toBeCloseTo(8, 5);
    expect(ohm.readouts.find((r) => r.symbol === 'P')?.rawValue).toBeCloseTo(16, 5);

    // Carnot: T1 = 600 K, T2 = 300 K, Q1 = 80 kJ => eta = 50%, A = 40 kJ, Q2 = 40 kJ
    const carnot = evaluatePhysicsSimulation('thermodynamic_engine', { T1: 600, T2: 300, Q1: 80 }, 1);
    expect(carnot.readouts.find((r) => r.symbol === 'η_max')?.rawValue).toBeCloseTo(50, 5);
    expect(carnot.readouts.find((r) => r.symbol === 'A')?.rawValue).toBeCloseTo(40, 5);
    expect(carnot.readouts.find((r) => r.symbol === 'Q_2')?.rawValue).toBeCloseTo(40, 5);
  });

  it('verifies Snell refraction vs Total Internal Reflection critical angle', () => {
    // Air (1.0) -> Glass (1.5) at 30°: sin(gamma) = 0.5 / 1.5 = 1/3 => gamma ≈ 19.47°
    const refr = evaluatePhysicsSimulation('snell_refraction', { alpha: 30, n1: 1.0, n2: 1.5 }, 0);
    expect(refr.readouts.find((r) => r.symbol === 'γ')?.rawValue).toBeCloseTo((Math.asin(1 / 3) * 180) / Math.PI, 2);

    // Glass (1.5) -> Air (1.0) at 60° (critical angle ~41.81°): Total Internal Reflection!
    const tir = evaluatePhysicsSimulation('snell_refraction', { alpha: 60, n1: 1.5, n2: 1.0 }, 0);
    expect(tir.statusBanner?.text.toLowerCase()).toContain('to‘la ichki qaytish');
  });

  it('verifies Einstein photoelectric cutoff, relativistic Lorentz factor, and radioactive half-life', () => {
    // Red light 650 nm => E_gamma = 1240/650 ≈ 1.91 eV < work function 2.3 eV => Ek_max = 0
    const belowCutoff = evaluatePhysicsSimulation('photoelectric_effect', { lambda: 650, workFn: 2.3, intensity: 90 }, 1);
    expect(belowCutoff.readouts.find((r) => r.symbol === 'E_k,max')?.rawValue).toBe(0);

    // UV light 310 nm => E_gamma = 1240/310 = 4.0 eV, workFn = 2.3 eV => Ek_max = 1.7 eV
    const aboveCutoff = evaluatePhysicsSimulation('photoelectric_effect', { lambda: 310, workFn: 2.3, intensity: 50 }, 1);
    expect(aboveCutoff.readouts.find((r) => r.symbol === 'E_k,max')?.rawValue).toBeCloseTo(1.7, 3);

    // Relativity: beta = 0.6 => gamma = 1 / 0.8 = 1.25; dt0 = 8 s => dt = 10 s; l0 = 50 m => l = 40 m
    const rel = evaluatePhysicsSimulation('relativistic_kinematics', { beta: 0.6, dt0: 8, l0: 50 }, 1);
    expect(rel.readouts.find((r) => r.symbol === 'γ')?.rawValue).toBeCloseTo(1.25, 5);
    expect(rel.readouts.find((r) => r.symbol === 'Δt')?.rawValue).toBeCloseTo(10, 5);
    expect(rel.readouts.find((r) => r.symbol === 'l')?.rawValue).toBeCloseTo(40, 5);

    // Radioactive decay: N0 = 800, T1/2 = 5 h, t = 15 h (3 half-lives) => N = 100
    const decay = evaluatePhysicsSimulation('radioactive_decay', { N0: 800, halfLife: 5, timeH: 15 }, 1);
    expect(decay.readouts.find((r) => r.symbol === 'N(t)')?.rawValue).toBeCloseTo(100, 5);

    expect(wavelengthNmToHex(450)).toMatch(/^#[0-9a-f]{6}$/i);
    expect(wavelengthNmToHex(650)).toMatch(/^#[0-9a-f]{6}$/i);
  });

  it('handles extreme slider boundary inputs without NaN or Infinity', () => {
    for (const kind of ALL_PHYSICS_SIM_KINDS as PhysicsSimKind[]) {
      const sliders = getDefaultSliders(kind);
      const minParams = Object.fromEntries(sliders.map((s) => [s.id, s.min]));
      const maxParams = Object.fromEntries(sliders.map((s) => [s.id, s.max]));
      for (const p of [minParams, maxParams]) {
        const res = evaluatePhysicsSimulation(kind, p, 2.0);
        expect(res.readouts.every((r) => Number.isFinite(r.rawValue)), `${kind} boundary NaN`).toBe(true);
        expect(res.graph.points.every((pt) => Number.isFinite(pt.x) && Number.isFinite(pt.y)), `${kind} graph boundary NaN`).toBe(true);
      }
    }
  });

  it('verifies thin-lens glass-plate limit (F=0), diverging/small focal lengths, damped resonance peak, relativistic xMax, and 1D kinematics sign regimes', () => {
    const plate = evaluatePhysicsSimulation('thin_lens_optics', { focalCm: 0, objDistCm: 20, objHeightCm: 4 }, 0);
    expect(plate.readouts.find((r) => r.symbol === 'D')?.rawValue).toBe(0);
    expect(plate.readouts.find((r) => r.symbol === 'Γ')?.rawValue).toBe(1);

    const shortFocal = evaluatePhysicsSimulation('thin_lens_optics', { focalCm: 2, objDistCm: 10, objHeightCm: 4 }, 0);
    expect(shortFocal.readouts.find((r) => r.symbol === 'D')?.rawValue).toBeCloseTo(50, 5);

    const diverging = evaluatePhysicsSimulation('thin_lens_optics', { focalCm: -12, objDistCm: 24, objHeightCm: 4 }, 0);
    expect(diverging.readouts.find((r) => r.symbol === 'f')?.rawValue).toBeCloseTo(-8, 4);
    expect(diverging.scene.isReal).toBe(false);

    // Heavy damping: omega0 = 2, beta = 3 => true peak on [0.5, 12] is at 0.5 rad/s, so A(w) <= A_rez everywhere
    for (const w of [0.5, 1, 2, 5]) {
      const res = evaluatePhysicsSimulation('resonance_damping', { omega0: 2, omega: w, beta: 3 }, 0);
      const aCur = res.readouts.find((r) => r.symbol === 'A(ω)')!.rawValue;
      const aRez = res.readouts.find((r) => r.symbol === 'A_rez')!.rawValue;
      expect(aCur).toBeLessThanOrEqual(aRez + 1e-9);
    }

    // Relativistic energy at max slider beta = 0.98 keeps activePoint on the curve (x = 0.98)
    const relMax = evaluatePhysicsSimulation('relativistic_energy', { beta: 0.98, E0: 10 }, 0);
    expect(relMax.graph.xMax).toBeCloseTo(0.98, 5);
    expect(relMax.graph.activePoint.x).toBeCloseTo(0.98, 5);

    // Kinematics 1D: v0 = 0, a = -2 speeds up in -OX (v*a > 0), whereas v0 = 10, a = -2, tMax = 2 decelerates (v*a < 0)
    const negSpeedup = evaluatePhysicsSimulation('kinematics_1d', { v0: 0, a: -2, tMax: 4 }, 0);
    expect(negSpeedup.statusBanner?.text).toContain('Tezlanuvchan harakat');
    const braking = evaluatePhysicsSimulation('kinematics_1d', { v0: 10, a: -2, tMax: 2 }, 0);
    expect(braking.statusBanner?.text).toContain('Sekinlanuvchan harakat');
    const uniform = evaluatePhysicsSimulation('kinematics_1d', { v0: 6, a: 0, tMax: 4 }, 0);
    expect(uniform.statusBanner?.text).toContain('tekis to‘g‘ri chiziqli');
  });

  it('verifies all 10 newly added UZBMB specification virtual laboratory models', () => {
    // 1. Math & Trigonometry toolkit: c = 20 N, alpha = 30°, n = 3 => a = 10 N, b = 10*sqrt(3) ≈ 17.32 N, pyth = 20 N
    const trig30 = evaluatePhysicsSimulation('math_trig_toolkit', { hypotenuse: 20, alpha: 30, expN: 3 }, 0);
    expect(trig30.readouts.find((r) => r.symbol === 'a')?.rawValue).toBeCloseTo(10, 4);
    expect(trig30.readouts.find((r) => r.symbol === 'b')?.rawValue).toBeCloseTo(20 * Math.cos(Math.PI / 6), 4);
    expect(trig30.readouts.find((r) => r.symbol === '√(a²+b²)')?.rawValue).toBeCloseTo(20, 5);
    expect(trig30.readouts.find((r) => r.symbol === 'c·10ⁿ')?.rawValue).toBeCloseTo(20000, 3);

    // 2. Rotational statics & lever balance: m1 = 6 kg, d1 = 0.8 m (M1 = 48 N·m), m2 = 4 kg, d2 = 1.2 m (M2 = 48 N·m) => ΔM = 0
    const leverEq = evaluatePhysicsSimulation('rotational_statics', { m1: 6, d1: 0.8, d2: 1.2 }, 0);
    expect(leverEq.readouts.find((r) => r.symbol === 'M_1')?.rawValue).toBeCloseTo(48, 5);
    expect(leverEq.readouts.find((r) => r.symbol === 'M_2')?.rawValue).toBeCloseTo(48, 5);
    expect(leverEq.readouts.find((r) => r.symbol === 'ΔM')?.rawValue).toBeCloseTo(0, 5);
    expect(leverEq.readouts.find((r) => r.symbol === 'N_tay')?.rawValue).toBeCloseTo(100, 5);

    // 3. Universal gravitation & Kepler orbits: h = R = 6400 km => r = 2R => g(h) = g0/4 = 2.5 m/s², v_orb = 8/sqrt(2) km/s
    const grav2R = evaluatePhysicsSimulation(
      'universal_gravitation',
      { altKm: 6400, satMassKg: 500, planetMassRatio: 1.0 },
      0,
    );
    expect(grav2R.readouts.find((r) => r.symbol === 'g(h)')?.rawValue).toBeCloseTo(2.5, 5);
    expect(grav2R.readouts.find((r) => r.symbol === 'v_orb')?.rawValue).toBeCloseTo(8 / Math.SQRT2, 3);
    expect(grav2R.readouts.find((r) => r.symbol === 'v_2(h)')?.rawValue).toBeCloseTo(8, 3);

    // 4. Humidity & Jurin capillarity: sigma = 72 mN/m, r = 0.4 mm => h = 2*0.072/(1000*10*0.0004) = 36 mm
    const cap = evaluatePhysicsSimulation(
      'humidity_surface_tension',
      { sigmaMn: 72, radiusMm: 0.4, humidityPct: 50 },
      0,
    );
    expect(cap.readouts.find((r) => r.symbol === 'h')?.rawValue).toBeCloseTo(36, 4);
    expect(cap.readouts.find((r) => r.symbol === 'Δp')?.rawValue).toBeCloseTo(360, 4);

    // 5. Solids elasticity & Young's modulus: F = 12 kN, S = 30 mm², E = 200 GPa, l0 = 2 m => sigma = 400 MPa, dl = 4 mm
    const young = evaluatePhysicsSimulation(
      'solids_elasticity_young',
      { forceKn: 12, areaMm2: 30, youngGpa: 200 },
      0,
    );
    expect(young.readouts.find((r) => r.symbol === 'σ')?.rawValue).toBeCloseTo(400, 4);
    expect(young.readouts.find((r) => r.symbol === 'Δl')?.rawValue).toBeCloseTo(4, 4);

    // 6. Kirchhoff networks: E1 = 20 V (R1=4), E2 = 6 V (R2=6), R3 = 4 => U_AB = 9 V, I1 = 2.75 A, I2 = -0.5 A, I3 = 2.25 A
    const kirch = evaluatePhysicsSimulation('kirchhoff_networks', { E1: 20, E2: 6, R3: 4 }, 0);
    const i1 = kirch.readouts.find((r) => r.symbol === 'I_1')!.rawValue;
    const i2 = kirch.readouts.find((r) => r.symbol === 'I_2')!.rawValue;
    const i3 = kirch.readouts.find((r) => r.symbol === 'I_3')!.rawValue;
    expect(i1).toBeCloseTo(2.75, 5);
    expect(i2).toBeCloseTo(-0.5, 5);
    expect(i3).toBeCloseTo(2.25, 5);
    expect(i1 + i2).toBeCloseTo(i3, 6);

    // 7. Faraday electrolysis: I = 4 A, t = 25 min (1500 s), k = 0.33 mg/C => q = 6000 C, m = 1.98 g
    const elec = evaluatePhysicsSimulation(
      'current_in_media_electrolysis',
      { currentA: 4, timeMin: 25, kMgPerC: 0.33 },
      0,
    );
    expect(elec.readouts.find((r) => r.symbol === 'q')?.rawValue).toBeCloseTo(6000, 4);
    expect(elec.readouts.find((r) => r.symbol === 'm')?.rawValue).toBeCloseTo(1.98, 4);

    // 8. AC RLC & Transformer: U1 = 100 V, N2/N1 = 2.0 => U2 = 200 V; near 50 Hz resonance Z ≈ 30 Ω
    const acRes = evaluatePhysicsSimulation('ac_transformer_lab', { freqHz: 50, indMh: 100, turnsRatio: 2.0 }, 0);
    expect(acRes.readouts.find((r) => r.symbol === 'U_2')?.rawValue).toBeCloseTo(200, 5);
    expect(acRes.readouts.find((r) => r.symbol === 'Z')?.rawValue).toBeCloseTo(30, 1);
    expect(acRes.readouts.find((r) => r.symbol === 'cos φ')?.rawValue).toBeGreaterThan(0.99);

    // 9. Spherical mirror lab: concave R = +24 cm (F = +12 cm), d = 36 cm => f = +18 cm, Γ = 0.5; convex R = -24 cm, d = 24 cm => f = -8 cm
    const concave = evaluatePhysicsSimulation('spherical_mirror_lab', { radiusCm: 24, objDistCm: 36, objHeightCm: 4 }, 0);
    expect(concave.readouts.find((r) => r.symbol === 'F')?.rawValue).toBeCloseTo(12, 5);
    expect(concave.readouts.find((r) => r.symbol === 'f')?.rawValue).toBeCloseTo(18, 5);
    expect(concave.readouts.find((r) => r.symbol === 'Γ')?.rawValue).toBeCloseTo(0.5, 5);

    const convex = evaluatePhysicsSimulation('spherical_mirror_lab', { radiusCm: -24, objDistCm: 24, objHeightCm: 4 }, 0);
    expect(convex.readouts.find((r) => r.symbol === 'f')?.rawValue).toBeCloseTo(-8, 5);
    expect(convex.scene.isReal).toBe(false);

    // 10. Nuclear fission reactor: rodPct = 50% => k = 1.00 stationary (N6 = 100); rodPct = 0% => k = 1.30 supercritical; m = 2.35 g => 192 GJ
    const crit = evaluatePhysicsSimulation('nuclear_fission_fusion', { rodPct: 50, fuelMassG: 2.35, generations: 6 }, 0);
    expect(crit.readouts.find((r) => r.symbol === 'k')?.rawValue).toBeCloseTo(1.0, 5);
    expect(crit.readouts.find((r) => r.symbol === 'N_n')?.rawValue).toBeCloseTo(100, 5);
    expect(crit.readouts.find((r) => r.symbol === 'E_to‘l')?.rawValue).toBeCloseTo(192, 3);

    const superCrit = evaluatePhysicsSimulation('nuclear_fission_fusion', { rodPct: 0, fuelMassG: 2.35, generations: 6 }, 0);
    expect(superCrit.readouts.find((r) => r.symbol === 'k')?.rawValue).toBeCloseTo(1.3, 5);
    expect(superCrit.readouts.find((r) => r.symbol === 'N_n')?.rawValue).toBeCloseTo(100 * Math.pow(1.3, 6), 2);
  });
});
