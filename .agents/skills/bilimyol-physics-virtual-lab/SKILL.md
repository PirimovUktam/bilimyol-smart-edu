---
name: bilimyol-physics-virtual-lab
description: Use when building, verifying, or updating interactive physics virtual laboratories, real-time mathematical simulation models, dynamic SVG graphs, schematics, or safe practical experiment cards for BilimYo‘l across Web (React/TS) and Flutter.
---

# BilimYo‘l Physics Virtual Laboratory & Scientific Visualization

## 1. Core Principle: Mathematical Fidelity First

Every virtual laboratory and schematic must be driven by a **pure, deterministic physics engine** (`src/features/lesson/physicsModels.ts` on Web, mirrored in `mobile/lib/features/lesson/physics_lab_widget.dart` on Flutter):
- Every displayed number, vector length, trajectory point, circuit current, ray angle, and graph curve MUST come from the exact same physical equations taught in the lesson.
- Never fake physics with disconnected decorative animations.
- Enforce physical domain boundaries (e.g. $m > 0$, $R \ge 0$, $\beta = v/c < 1$, total internal reflection when $n_1 \sin\alpha \ge n_2$, zero photoelectric current when $h\nu < A_{\text{chiq}}$ or $eU_{\text{torm}} \ge E_{k,\max}$).

## 2. Mandatory Virtual Lab Interactive Capabilities

Every `PhysicsLabConfig` (`step.physicsLab`) renders a full inquiry workbench with:
1. **Prediction Prompt (`PREDICT`)**: Learner formulates/selects a hypothesis before verifying experimental output.
2. **Interactive Parameter Sliders**: 2–3 continuous physical controls with symbol, name, current value, and SI unit.
3. **Simulation Transport Controls**: `Play / Pause`, `Step (+Δt)`, and `Reset` (restores default parameters, time $t = 0$, and clears active completion when explicitly reset).
4. **Real-Time Visual Apparatus (SVG / CustomPainter)**:
   - Motion & Dynamics: tracks, projectiles, velocity/acceleration/force vectors ($\vec{v}, \vec{a}, \vec{F}$), collisions, buoyancy tanks.
   - Molecular & Thermo: kinetic gas particles, movable piston-cylinder, heating/phase-transition calorimeter, Carnot heat engine flow.
   - Electromagnetism: Coulomb field vectors, parallel-plate capacitor, live DC circuits (EMF, resistors, ammeter, voltmeter, bulb glow), cyclotron/Faraday induction coil.
   - Waves & Optics: spring/pendulum harmonic motion, resonance response, travelling waves, Snell refraction/TIR laser bench, thin lens 3-ray tracer, Young double-slit fringes, Malus polarizers.
   - Modern Physics: relativistic light-clock spacecraft, photoelectric vacuum tube, Bohr quantum transitions, radioactive half-life decay chamber.
5. **Live Digital Readouts & Formula Panel**: Instantaneous SI readouts + KaTeX governing equation updating synchronously on every slider change.
6. **Dynamic Coordinate Graph**: Real-time linked SVG curve ($x(t)$, $v(t)$, $a(F)$, $p(V)$, $I(U)$, $A(\omega)$, $I(y)$, $E_k(\nu)$, $N(t)$) with active operating-point marker.
7. **Experiment Measurement Table**: `"O‘lchovni jadvalga yozish"` button logs trial rows (`#`, input parameters, measured outputs) so learners analyze multi-trial patterns.
8. **Observation & Conclusion Gate**: Verifies prediction vs observation, displays scientific conclusion, and unlocks lesson step progression.

## 3. Safety & Accessibility Rules

- **Safety First**: Classify every practical extension explicitly:
  - `safe_home`: Low-risk household observations (ruler, stopwatch, shadow, plastic comb, water glass) — MUST still state clear safety precautions.
  - `virtual_only`: High voltage, mains electricity, open flame/boiling steam, lasers, radioactive sources, high pressure, heavy projectiles — NEVER instruct learners to perform at home; explicitly state why virtual simulation or supervised specialist lab is required.
- **Reduced Motion & Mobile Touch**:
  - Respect `prefers-reduced-motion`: disable auto-looping motion while preserving manual slider scrubbing, `+Δt` stepping, live readouts, and dynamic graphs.
  - Maintain `≥ 44px` touch targets and zero horizontal overflow at `360px` / `390px` mobile viewports.
