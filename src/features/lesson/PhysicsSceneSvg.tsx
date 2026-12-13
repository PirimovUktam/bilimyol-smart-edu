import React from 'react';
import type { PhysicsSimulationOutput } from './physicsModels';

export const PhysicsSceneSvg: React.FC<{
  output: PhysicsSimulationOutput;
  ariaLabel: string;
}> = ({ output, ariaLabel }) => {
  const { simKind, scene, timeSeconds } = output;
  const num = (k: string, fb = 0) => (typeof scene[k] === 'number' ? (scene[k] as number) : fb);
  const bool = (k: string) => Boolean(scene[k]);
  const str = (k: string, fb = '#3b82f6') => (typeof scene[k] === 'string' ? (scene[k] as string) : fb);

  const renderContent = () => {
    switch (simKind) {
      case 'measurement_si':
      case 'measurement_error': {
        const ratio = simKind === 'measurement_si' ? num('rulerRatio', 0.5) : Math.min(1, num('L0', 50) / 120);
        const barW = Math.max(28, Math.min(250, ratio * 250));
        const errPx = simKind === 'measurement_error' ? Math.max(3, num('absErr', 0.5) * 4) : 0;
        return (
          <g>
            {/* Ruler body */}
            <rect x="40" y="135" width="300" height="36" rx="6" fill="#1e293b" stroke="#64748b" strokeWidth="1.5" />
            {Array.from({ length: 26 }, (_, i) => {
              const x = 50 + i * 11;
              const major = i % 5 === 0;
              return (
                <g key={i}>
                  <line x1={x} y1="135" x2={x} y2={major ? 153 : 145} stroke={major ? '#e2e8f0' : '#94a3b8'} strokeWidth={major ? 1.5 : 1} />
                  {major && <text x={x} y="165" fill="#cbd5e1" fontSize="9" textAnchor="middle" fontFamily="monospace">{i * 10}</text>}
                </g>
              );
            })}
            {/* Measured specimen */}
            <rect x="50" y="88" width={barW} height="34" rx="6" fill="#4f46e5" stroke="#818cf8" strokeWidth="2" />
            {/* Caliper jaws */}
            <path d="M50,72 L50,135 M44,72 L56,72" stroke="#38bdf8" strokeWidth="3" strokeLinecap="round" />
            <path d={`M${50 + barW},72 L${50 + barW},135 M${44 + barW},72 L${56 + barW},72`} stroke="#f59e0b" strokeWidth="3" strokeLinecap="round" />
            {errPx > 0 && (
              <rect
                x={50 + barW - errPx}
                y="82"
                width={errPx * 2}
                height="46"
                fill="rgba(245, 158, 11, 0.25)"
                stroke="#f59e0b"
                strokeDasharray="3 2"
              />
            )}
            <line x1="50" y1="64" x2={50 + barW} y2="64" stroke="#10b981" strokeWidth="2" />
            <text x={50 + barW / 2} y="56" fill="#6ee7b7" fontSize="11" fontWeight="bold" textAnchor="middle" fontFamily="monospace">
              {simKind === 'measurement_si' ? `L = ${num('lengthM').toFixed(2)} m` : `L = ${num('L0').toFixed(1)} ± ${num('absErr').toFixed(2)} mm`}
            </text>
          </g>
        );
      }

      case 'vector_addition': {
        const A = num('A', 6);
        const B = num('B', 8);
        const Rx = num('Rx', 6);
        const Ry = num('Ry', 8);
        const maxReach = Math.max(A + B, 12);
        const scale = Math.min(5.2, 130 / maxReach);
        const ox = 185;
        const oy = 182;
        const ax = ox + A * scale;
        const ay = oy;
        const rx = ox + Rx * scale;
        const ry = oy - Ry * scale;
        const bx = ox + (Rx - A) * scale;
        const by = oy - Ry * scale;
        const rLabelRight = rx <= 275;
        const bLabelLeft = bx <= ox;
        return (
          <g>
            <line x1="25" y1={oy} x2="375" y2={oy} stroke="#334155" strokeWidth="1.5" />
            <line x1={ox} y1="22" x2={ox} y2="206" stroke="#334155" strokeWidth="1.5" />
            {/* Parallelogram dashed */}
            <line x1={ax} y1={ay} x2={rx} y2={ry} stroke="#10b981" strokeWidth="1.5" strokeDasharray="4 3" opacity="0.7" />
            <line x1={bx} y1={by} x2={rx} y2={ry} stroke="#38bdf8" strokeWidth="1.5" strokeDasharray="4 3" opacity="0.7" />
            {/* Vector A */}
            <line x1={ox} y1={oy} x2={ax} y2={ay} stroke="#38bdf8" strokeWidth="3.5" strokeLinecap="round" />
            <circle cx={ax} cy={ay} r="3.5" fill="#38bdf8" />
            <text x={(ox + ax) / 2} y={oy + 16} fill="#38bdf8" fontSize="11" fontWeight="bold" textAnchor="middle">
              A ({A} N)
            </text>
            {/* Vector B */}
            <line x1={ox} y1={oy} x2={bx} y2={by} stroke="#10b981" strokeWidth="3.5" strokeLinecap="round" />
            <circle cx={bx} cy={by} r="3.5" fill="#10b981" />
            <text
              x={Math.max(30, Math.min(370, bLabelLeft ? bx - 6 : bx + 6))}
              y={Math.max(24, by - 8)}
              fill="#10b981"
              fontSize="11"
              fontWeight="bold"
              textAnchor={bLabelLeft ? 'end' : 'start'}
            >
              B ({B} N)
            </text>
            {/* Resultant R */}
            <line x1={ox} y1={oy} x2={rx} y2={ry} stroke="#f59e0b" strokeWidth="4" strokeLinecap="round" />
            <circle cx={rx} cy={ry} r="4.5" fill="#f59e0b" />
            <text
              x={rLabelRight ? Math.max(28, rx + 8) : Math.min(372, rx - 8)}
              y={Math.max(24, ry - 8)}
              fill="#fbbf24"
              fontSize="12"
              fontWeight="bold"
              textAnchor={rLabelRight ? 'start' : 'end'}
            >
              R = {num('R').toFixed(1)} N
            </text>
          </g>
        );
      }

      case 'motion_graphs':
      case 'kinematics_1d': {
        const xVal = num('xCur', 10);
        const vVal = simKind === 'motion_graphs' ? num('v', 3) : num('vCur', 5);
        const aVal = simKind === 'kinematics_1d' ? num('a', 2) : 0;
        const clampedX = 55 + Math.max(0, Math.min(270, (xVal + 20) * 2.2));
        return (
          <g>
            {/* Track */}
            <line x1="30" y1="158" x2="370" y2="158" stroke="#64748b" strokeWidth="3" />
            {Array.from({ length: 8 }, (_, i) => (
              <g key={i}>
                <line x1={45 + i * 44} y1="158" x2={45 + i * 44} y2="167" stroke="#94a3b8" strokeWidth="1.5" />
                <text x={45 + i * 44} y="181" fill="#94a3b8" fontSize="9" textAnchor="middle" fontFamily="monospace">{i * 20 - 20}m</text>
              </g>
            ))}
            {/* Strobe dots */}
            {[0.2, 0.45, 0.7].map((f, idx) => (
              <circle key={idx} cx={55 + (clampedX - 55) * f} cy="138" r="4" fill="#6366f1" opacity={0.35 + idx * 0.2} />
            ))}
            {/* Cart */}
            <rect x={clampedX - 24} y="122" width="48" height="26" rx="7" fill="#4f46e5" stroke="#a5b4fc" strokeWidth="2" />
            <circle cx={clampedX - 13} cy="152" r="6" fill="#0f172a" stroke="#cbd5e1" strokeWidth="2" />
            <circle cx={clampedX + 13} cy="152" r="6" fill="#0f172a" stroke="#cbd5e1" strokeWidth="2" />
            {/* Velocity vector */}
            <line x1={clampedX} y1="108" x2={clampedX + Math.max(-55, Math.min(55, vVal * 4))} y2="108" stroke="#10b981" strokeWidth="3" strokeLinecap="round" />
            <text x={clampedX} y="98" fill="#6ee7b7" fontSize="11" fontWeight="bold" textAnchor="middle">v = {vVal.toFixed(1)} m/s</text>
            {simKind === 'kinematics_1d' && (
              <text x={clampedX} y="78" fill="#fbbf24" fontSize="10" fontWeight="bold" textAnchor="middle">a = {aVal.toFixed(1)} m/s²</text>
            )}
          </g>
        );
      }

      case 'projectile_freefall': {
        const range = Math.max(num('rangeL', 40), 1);
        const hMax = Math.max(num('hMax', 10), 1);
        const scaleX = 280 / Math.max(range, 10);
        const scaleY = 120 / Math.max(hMax, 5);
        const bx = 50 + Math.min(290, num('xCur') * scaleX);
        const by = 180 - Math.min(140, num('yCur') * scaleY);
        const pathPts = Array.from({ length: 25 }, (_, i) => {
          const frac = i / 24;
          const px = 50 + Math.min(290, range * frac * scaleX);
          const py = 180 - Math.min(140, 4 * hMax * frac * (1 - frac) * scaleY);
          return `${i === 0 ? 'M' : 'L'}${px.toFixed(1)},${py.toFixed(1)}`;
        }).join(' ');
        return (
          <g>
            <line x1="30" y1="180" x2="370" y2="180" stroke="#64748b" strokeWidth="2.5" />
            <path d={pathPts} fill="none" stroke="#38bdf8" strokeWidth="2" strokeDasharray="5 4" />
            {/* Launcher */}
            <circle cx="50" cy="180" r="9" fill="#334155" stroke="#94a3b8" strokeWidth="2" />
            {/* Projectile */}
            <circle cx={bx} cy={by} r="8" fill="#f59e0b" stroke="#fff" strokeWidth="2" />
            {/* vx & vy vectors */}
            <line x1={bx} y1={by} x2={bx + Math.min(40, num('v0x') * 1.5)} y2={by} stroke="#10b981" strokeWidth="2.5" />
            <line x1={bx} y1={by} x2={bx} y2={by - Math.max(-36, Math.min(36, num('vyCur') * 1.5))} stroke="#fb7185" strokeWidth="2.5" />
            <text x="200" y="34" fill="#cbd5e1" fontSize="11" fontWeight="bold" textAnchor="middle" fontFamily="monospace">
              H_max = {num('hMax').toFixed(1)} m · L = {num('rangeL').toFixed(1)} m
            </text>
          </g>
        );
      }

      case 'newton_dynamics': {
        const cx = 175 + Math.min(90, num('xDisp') * 4);
        const fPull = Math.min(75, num('F') * 1.2);
        const fFric = Math.min(75, num('fActual') * 1.2);
        return (
          <g>
            <line x1="25" y1="162" x2="375" y2="162" stroke="#64748b" strokeWidth="3" />
            {Array.from({ length: 16 }, (_, i) => (
              <line key={i} x1={35 + i * 21} y1="162" x2={28 + i * 21} y2="171" stroke="#475569" strokeWidth="1.5" />
            ))}
            {/* Block */}
            <rect x={cx - 32} y="106" width="64" height="56" rx="8" fill="#4f46e5" stroke="#c7d2fe" strokeWidth="2" />
            <text x={cx} y="138" fill="#fff" fontSize="12" fontWeight="bold" textAnchor="middle">{num('m')} kg</text>
            {/* F pull */}
            {fPull > 1 && <line x1={cx + 32} y1="134" x2={cx + 32 + fPull} y2="134" stroke="#10b981" strokeWidth="4" strokeLinecap="round" />}
            {/* f friction */}
            {fFric > 1 && <line x1={cx - 32} y1="152" x2={cx - 32 - fFric} y2="152" stroke="#fb7185" strokeWidth="3.5" strokeLinecap="round" />}
            {/* N and mg */}
            <line x1={cx} y1="106" x2={cx} y2="62" stroke="#38bdf8" strokeWidth="2.5" strokeLinecap="round" />
            <line x1={cx} y1="162" x2={cx} y2="202" stroke="#f59e0b" strokeWidth="2.5" strokeLinecap="round" />
            <text x={cx + 38} y="124" fill="#6ee7b7" fontSize="10" fontWeight="bold">F={num('F')}N</text>
            <text x={cx - 38} y="145" fill="#fda4af" fontSize="10" fontWeight="bold" textAnchor="end">f={num('fActual').toFixed(0)}N</text>
          </g>
        );
      }

      case 'energy_skate_ramp': {
        const osc = num('osc', 0.7);
        const eTotal = Math.max(1, num('eTotal', 100));
        const bx = 155 + osc * 95;
        const by = 172 - osc * osc * 105;
        const barH = (val: number) => Math.max(2, (val / eTotal) * 110);
        return (
          <g>
            {/* Parabolic U-Ramp */}
            <path d="M 55 62 Q 155 282 255 62" fill="none" stroke="#64748b" strokeWidth="4" strokeLinecap="round" />
            <circle cx={bx} cy={by} r="10" fill="#f59e0b" stroke="#fff" strokeWidth="2.5" />
            {/* Energy Bars */}
            {[
              { label: 'Ep', val: num('ep'), color: '#38bdf8', x: 292 },
              { label: 'Ek', val: num('ek'), color: '#10b981', x: 324 },
              { label: 'Q', val: num('qHeat'), color: '#fb7185', x: 356 },
            ].map((b) => {
              const h = barH(b.val);
              return (
                <g key={b.label}>
                  <rect x={b.x} y={175 - h} width="18" height={h} rx="4" fill={b.color} />
                  <text x={b.x + 9} y="192" fill="#cbd5e1" fontSize="10" fontWeight="bold" textAnchor="middle">{b.label}</text>
                </g>
              );
            })}
          </g>
        );
      }

      case 'momentum_collisions': {
        const collided = bool('collided');
        const phase = num('phase', 0);
        const c1x = collided ? 185 + (phase - 1.6) * num('v1f') * 8 : 75 + phase * 62;
        const c2x = collided ? 225 + (phase - 1.6) * num('v2f') * 8 : 295 - phase * 40;
        return (
          <g>
            <line x1="25" y1="162" x2="375" y2="162" stroke="#64748b" strokeWidth="3" />
            <rect x={Math.max(30, Math.min(310, c1x)) - 26} y="122" width="52" height="32" rx="7" fill="#3b82f6" stroke="#93c5fd" strokeWidth="2" />
            <text x={Math.max(30, Math.min(310, c1x))} y="142" fill="#fff" fontSize="11" fontWeight="bold" textAnchor="middle">m₁={num('m1')}</text>
            <rect x={Math.max(70, Math.min(355, c2x)) - 26} y="122" width="52" height="32" rx="7" fill="#10b981" stroke="#6ee7b7" strokeWidth="2" />
            <text x={Math.max(70, Math.min(355, c2x))} y="142" fill="#fff" fontSize="11" fontWeight="bold" textAnchor="middle">m₂={num('m2')}</text>
            <text x="200" y="45" fill="#e2e8f0" fontSize="11" fontWeight="bold" textAnchor="middle" fontFamily="monospace">
              p₀ = {output.readouts[0]?.value} kg·m/s = p₁ ({collided ? 'To‘qnashuvdan keyin' : 'Yaqinlashmoqda'})
            </text>
          </g>
        );
      }

      case 'buoyancy_archimedes': {
        const sub = num('subRatio', 0.7);
        const floats = bool('floats');
        const waterTop = 95;
        const blockSize = 52;
        const blockY = floats ? waterTop - blockSize * (1 - sub) : 140;
        return (
          <g>
            {/* Tank */}
            <rect x="105" y="55" width="190" height="145" rx="8" fill="none" stroke="#94a3b8" strokeWidth="2.5" />
            <rect x="107" y={waterTop} width="186" height={200 - waterTop - 2} rx="6" fill="rgba(14, 165, 233, 0.28)" />
            <line x1="107" y1={waterTop} x2="293" y2={waterTop} stroke="#38bdf8" strokeWidth="2" />
            {/* Block */}
            <rect x="174" y={blockY} width={blockSize} height={blockSize} rx="8" fill="#f59e0b" stroke="#fde68a" strokeWidth="2" />
            {/* Vectors */}
            <line x1="200" y1={blockY + 10} x2="200" y2={blockY - 28} stroke="#10b981" strokeWidth="3.5" strokeLinecap="round" />
            <line x1="200" y1={blockY + blockSize - 10} x2="200" y2={blockY + blockSize + 28} stroke="#fb7185" strokeWidth="3.5" strokeLinecap="round" />
            <text x="212" y={blockY - 12} fill="#6ee7b7" fontSize="11" fontWeight="bold">F_A = {num('fa').toFixed(1)} N</text>
            <text x="212" y={blockY + blockSize + 22} fill="#fda4af" fontSize="11" fontWeight="bold">mg = {num('fg').toFixed(1)} N</text>
          </g>
        );
      }

      case 'kinetic_gas_particles':
      case 'ideal_gas_laws': {
        const pistonRatio = simKind === 'ideal_gas_laws' ? num('pistonRatio', 0.5) : Math.min(1, num('volumeL', 10) / 30);
        const boxW = 90 + pistonRatio * 180;
        const speedScale = Math.sqrt(num('T', 300) / 300);
        return (
          <g>
            <rect x="55" y="48" width={boxW} height="130" rx="8" fill="rgba(30, 41, 59, 0.85)" stroke="#94a3b8" strokeWidth="2.5" />
            {/* Movable piston */}
            <rect x={55 + boxW - 10} y="50" width="12" height="126" fill="#64748b" stroke="#cbd5e1" strokeWidth="1.5" />
            {Array.from({ length: 18 }, (_, i) => {
              const px = 68 + ((i * 37 + timeSeconds * 55 * speedScale * (i % 2 === 0 ? 1 : -1)) % (boxW - 28) + (boxW - 28)) % (boxW - 28);
              const py = 62 + ((i * 29 + timeSeconds * 43 * speedScale * (i % 3 === 0 ? 1 : -1)) % 102 + 102) % 102;
              return <circle key={i} cx={px} cy={py} r="4.5" fill={num('T', 300) > 400 ? '#fb7185' : '#38bdf8'} />;
            })}
            <text x="200" y="200" fill="#cbd5e1" fontSize="11" fontWeight="bold" textAnchor="middle" fontFamily="monospace">
              p = {num('pKpa').toFixed(0)} kPa · T = {num('T').toFixed(0)} K
            </text>
          </g>
        );
      }

      case 'calorimetry_heating': {
        const tCur = num('tCurC', 20);
        const mercH = Math.max(10, Math.min(115, ((tCur + 25) / 130) * 115));
        return (
          <g>
            {/* Calorimeter vessel */}
            <rect x="120" y="70" width="130" height="120" rx="10" fill="#1e293b" stroke="#94a3b8" strokeWidth="2.5" />
            <rect x="126" y="105" width="118" height="80" rx="6" fill={tCur <= 0 ? 'rgba(186, 230, 253, 0.45)' : 'rgba(56, 189, 248, 0.35)'} />
            {/* Heater coil */}
            <path d="M145,172 Q155,155 165,172 T185,172 T205,172 T225,172" fill="none" stroke="#f97316" strokeWidth="3.5" />
            {/* Thermometer */}
            <rect x="278" y="45" width="16" height="135" rx="8" fill="#0f172a" stroke="#cbd5e1" strokeWidth="2" />
            <rect x="282" y={175 - mercH} width="8" height={mercH} rx="4" fill="#ef4444" />
            <circle cx="286" cy="178" r="11" fill="#ef4444" stroke="#cbd5e1" strokeWidth="2" />
            <text x="185" y="94" fill="#e2e8f0" fontSize="12" fontWeight="bold" textAnchor="middle">
              {tCur <= 0 ? 'Muz / Erish (0°C)' : tCur >= 100 ? 'Qaynash (100°C)' : `Suv: ${tCur.toFixed(1)} °C`}
            </text>
          </g>
        );
      }

      case 'thermodynamic_engine': {
        return (
          <g>
            <rect x="45" y="45" width="90" height="130" rx="12" fill="rgba(239, 68, 68, 0.22)" stroke="#ef4444" strokeWidth="2" />
            <text x="90" y="102" fill="#fca5a5" fontSize="12" fontWeight="bold" textAnchor="middle">Isitkich</text>
            <text x="90" y="122" fill="#fff" fontSize="13" fontWeight="bold" textAnchor="middle">T₁ = {num('T1')} K</text>

            <circle cx="205" cy="110" r="36" fill="#1e293b" stroke="#f59e0b" strokeWidth="3" />
            <text x="205" y="108" fill="#fbbf24" fontSize="11" fontWeight="bold" textAnchor="middle">η = {num('eta').toFixed(0)}%</text>
            <text x="205" y="124" fill="#e2e8f0" fontSize="10" textAnchor="middle">A={num('A').toFixed(0)}kJ</text>

            <rect x="275" y="45" width="90" height="130" rx="12" fill="rgba(56, 189, 248, 0.2)" stroke="#38bdf8" strokeWidth="2" />
            <text x="320" y="102" fill="#bae6fd" fontSize="12" fontWeight="bold" textAnchor="middle">Sovitkich</text>
            <text x="320" y="122" fill="#fff" fontSize="13" fontWeight="bold" textAnchor="middle">T₂ = {num('T2')} K</text>

            <line x1="138" y1="110" x2="166" y2="110" stroke="#ef4444" strokeWidth="5" />
            <line x1="244" y1="110" x2="272" y2="110" stroke="#38bdf8" strokeWidth="4" />
            <line x1="205" y1="148" x2="205" y2="195" stroke="#10b981" strokeWidth="5" />
            <text x="205" y="210" fill="#6ee7b7" fontSize="11" fontWeight="bold" textAnchor="middle">Foydali ish A</text>
          </g>
        );
      }

      case 'coulomb_electric_field':
      case 'capacitor_lab': {
        if (simKind === 'capacitor_lab') {
          const gap = Math.max(24, Math.min(110, num('gapMm', 2) * 10));
          const plateH = Math.max(60, Math.min(130, num('areaCm2', 200) * 0.26));
          const x1 = 200 - gap / 2;
          const x2 = 200 + gap / 2;
          return (
            <g>
              <rect x={x1 - 10} y={110 - plateH / 2} width="10" height={plateH} rx="3" fill="#ef4444" />
              <rect x={x2} y={110 - plateH / 2} width="10" height={plateH} rx="3" fill="#38bdf8" />
              <rect x={x1} y={114 - plateH / 2} width={gap} height={plateH - 8} fill="rgba(99, 102, 241, 0.16)" />
              {[-2, -1, 0, 1, 2].map((row) => (
                <line key={row} x1={x1 + 4} y1={110 + row * (plateH / 6)} x2={x2 - 4} y2={110 + row * (plateH / 6)} stroke="#fbbf24" strokeWidth="2" />
              ))}
              <text x="200" y="198" fill="#cbd5e1" fontSize="11" fontWeight="bold" textAnchor="middle" fontFamily="monospace">
                C = {num('capPf').toFixed(1)} pF · U = {num('U')} V
              </text>
            </g>
          );
        }
        const sep = Math.max(70, Math.min(240, num('distCm', 20) * 4.5));
        const x1 = 200 - sep / 2;
        const x2 = 200 + sep / 2;
        const q1 = num('q1', 4);
        const q2 = num('q2', -4);
        const attract = bool('attractive');
        return (
          <g>
            <circle cx={x1} cy="110" r="20" fill={q1 >= 0 ? '#ef4444' : '#3b82f6'} stroke="#fff" strokeWidth="2" />
            <text x={x1} y="114" fill="#fff" fontSize="12" fontWeight="bold" textAnchor="middle">{q1 > 0 ? `+${q1}` : q1}</text>
            <circle cx={x2} cy="110" r="20" fill={q2 >= 0 ? '#ef4444' : '#3b82f6'} stroke="#fff" strokeWidth="2" />
            <text x={x2} y="114" fill="#fff" fontSize="12" fontWeight="bold" textAnchor="middle">{q2 > 0 ? `+${q2}` : q2}</text>
            {q1 !== 0 && q2 !== 0 && (
              <>
                <line x1={x1} y1="76" x2={attract ? x1 + 32 : x1 - 32} y2="76" stroke="#f59e0b" strokeWidth="3.5" strokeLinecap="round" />
                <line x1={x2} y1="76" x2={attract ? x2 - 32 : x2 + 32} y2="76" stroke="#f59e0b" strokeWidth="3.5" strokeLinecap="round" />
              </>
            )}
            <text x="200" y="185" fill="#fde68a" fontSize="11" fontWeight="bold" textAnchor="middle" fontFamily="monospace">
              F = {num('forceN').toFixed(2)} N ({attract ? 'Tortishish' : 'Itarilish'})
            </text>
          </g>
        );
      }

      case 'ohm_circuit_lab':
      case 'series_parallel_circuits': {
        const parallel = simKind === 'series_parallel_circuits' && bool('parallel');
        const current = simKind === 'ohm_circuit_lab' ? num('I', 2) : num('I', 2);
        const glow = Math.min(1, current / 5);
        return (
          <g>
            {/* Outer Circuit Loop */}
            <rect x="65" y="45" width="270" height="130" rx="12" fill="none" stroke="#94a3b8" strokeWidth="3" />
            {/* Battery on left */}
            <rect x="52" y="92" width="26" height="36" fill="#0f172a" />
            <line x1="54" y1="102" x2="76" y2="102" stroke="#10b981" strokeWidth="3.5" />
            <line x1="59" y1="116" x2="71" y2="116" stroke="#94a3b8" strokeWidth="2.5" />
            {/* Top Resistor R1 / R */}
            <rect x="165" y="33" width="68" height="24" rx="4" fill="#4f46e5" stroke="#c7d2fe" strokeWidth="2" />
            <text x="199" y="49" fill="#fff" fontSize="11" fontWeight="bold" textAnchor="middle">
              {simKind === 'ohm_circuit_lab' ? `R=${num('R')}Ω` : `R₁=${num('R1')}Ω`}
            </text>
            {parallel ? (
              <>
                <line x1="130" y1="45" x2="130" y2="105" stroke="#94a3b8" strokeWidth="2.5" />
                <line x1="268" y1="45" x2="268" y2="105" stroke="#94a3b8" strokeWidth="2.5" />
                <line x1="130" y1="105" x2="268" y2="105" stroke="#94a3b8" strokeWidth="2.5" />
                <rect x="165" y="93" width="68" height="24" rx="4" fill="#0ea5e9" stroke="#bae6fd" strokeWidth="2" />
                <text x="199" y="109" fill="#fff" fontSize="11" fontWeight="bold" textAnchor="middle">R₂={num('R2')}Ω</text>
              </>
            ) : simKind === 'series_parallel_circuits' ? (
              <>
                <rect x="250" y="33" width="64" height="24" rx="4" fill="#0ea5e9" stroke="#bae6fd" strokeWidth="2" />
                <text x="282" y="49" fill="#fff" fontSize="11" fontWeight="bold" textAnchor="middle">R₂={num('R2')}Ω</text>
              </>
            ) : null}
            {/* Ammeter & Glowing Lamp */}
            <circle cx="335" cy="110" r="16" fill="#0f172a" stroke="#38bdf8" strokeWidth="2.5" />
            <text x="335" y="114" fill="#38bdf8" fontSize="12" fontWeight="bold" textAnchor="middle">A</text>
            <circle cx="199" cy="175" r={16 + glow * 8} fill={`rgba(250, 204, 21, ${0.18 + glow * 0.45})`} />
            <circle cx="199" cy="175" r="14" fill="#facc15" stroke="#fef08a" strokeWidth="2" />
            <text x="199" y="206" fill="#fde68a" fontSize="11" fontWeight="bold" textAnchor="middle" fontFamily="monospace">
              I = {current.toFixed(2)} A
            </text>
          </g>
        );
      }

      case 'magnetic_induction':
      case 'lc_electromagnetic_wave': {
        const offset = simKind === 'magnetic_induction' ? num('magnetPos', 0) * 32 : Math.cos(timeSeconds * 3) * 20;
        const bStrength = Math.min(1, Math.max(0.25, num('B', 0.8) / 1.6));
        const emfInst = num('emfInst', 0);
        const needleAngle = Math.max(-42, Math.min(42, emfInst * 1.8));
        return (
          <g>
            {/* Solenoid Coil */}
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <ellipse key={i} cx={215 + i * 18} cy="112" rx="10" ry="34" fill="none" stroke="#f59e0b" strokeWidth="3" />
            ))}
            {simKind === 'magnetic_induction' ? (
              <>
                {/* Magnet + Closed Dipole Magnetic Field Lines (maydon chiziqlari N -> S) */}
                <g data-magnetic-field-lines="true" transform={`translate(${offset.toFixed(1)}, 0)`}>
                  {/* Outer upper & lower closed dipole field loops from N (x=156) back to S (x=52) */}
                  {[26, 48, 70].map((spread, idx) => (
                    <g key={spread} opacity={(0.45 + bStrength * 0.45 - idx * 0.1).toFixed(2)}>
                      <path
                        d={`M 156 106 C ${212 + idx * 24} ${96 - spread}, ${18 - idx * 10} ${96 - spread}, 52 106`}
                        fill="none"
                        stroke="#38bdf8"
                        strokeWidth="1.6"
                        strokeDasharray="4 2"
                      />
                      {/* Upper loop arrowhead pointing left (N -> S outside magnet) */}
                      <polygon
                        points={`100,${(103 - spread * 0.75).toFixed(1)} 108,${(99 - spread * 0.75).toFixed(1)} 108,${(107 - spread * 0.75).toFixed(1)}`}
                        fill="#38bdf8"
                      />
                      <path
                        d={`M 156 118 C ${212 + idx * 24} ${128 + spread}, ${18 - idx * 10} ${128 + spread}, 52 118`}
                        fill="none"
                        stroke="#38bdf8"
                        strokeWidth="1.6"
                        strokeDasharray="4 2"
                      />
                      {/* Lower loop arrowhead pointing left (N -> S outside magnet) */}
                      <polygon
                        points={`100,${(121 + spread * 0.75).toFixed(1)} 108,${(117 + spread * 0.75).toFixed(1)} 108,${(125 + spread * 0.75).toFixed(1)}`}
                        fill="#38bdf8"
                      />
                    </g>
                  ))}
                  {/* Axial flux lines piercing out of N pole right through the solenoid coil */}
                  {[-10, 0, 10].map((dy) => (
                    <g key={dy} opacity={(0.55 + bStrength * 0.4).toFixed(2)}>
                      <line x1="156" y1={112 + dy} x2="312" y2={112 + dy * 1.35} stroke="#38bdf8" strokeWidth="1.7" strokeDasharray="5 3" />
                      <polygon
                        points={`${192},${112 + dy} ${184},${108.5 + dy} ${184},${115.5 + dy}`}
                        fill="#38bdf8"
                      />
                    </g>
                  ))}
                  {/* Bar Magnet S-N */}
                  <rect x="52" y="95" width="52" height="34" rx="4" fill="#3b82f6" stroke="#93c5fd" strokeWidth="1" />
                  <rect x="104" y="95" width="52" height="34" rx="4" fill="#ef4444" stroke="#fca5a5" strokeWidth="1" />
                  <text x="78" y="117" fill="#fff" fontSize="13" fontWeight="bold" textAnchor="middle">S</text>
                  <text x="130" y="117" fill="#fff" fontSize="13" fontWeight="bold" textAnchor="middle">N</text>
                </g>
                {/* Galvanometer connected to solenoid */}
                <line x1="215" y1="146" x2="215" y2="174" stroke="#94a3b8" strokeWidth="2" />
                <line x1="305" y1="146" x2="305" y2="174" stroke="#94a3b8" strokeWidth="2" />
                <line x1="215" y1="174" x2="345" y2="174" stroke="#94a3b8" strokeWidth="2" />
                <circle cx="356" cy="166" r="18" fill="#0f172a" stroke="#10b981" strokeWidth="2" />
                <line
                  x1="356"
                  y1="172"
                  x2={356 + 12 * Math.sin((needleAngle * Math.PI) / 180)}
                  y2={172 - 12 * Math.cos((needleAngle * Math.PI) / 180)}
                  stroke="#f43f5e"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                />
                <text x="356" y="157" fill="#6ee7b7" fontSize="8.5" fontWeight="bold" textAnchor="middle">G</text>
              </>
            ) : (
              <>
                <line x1="95" y1="82" x2="95" y2="148" stroke="#38bdf8" strokeWidth="5" />
                <line x1="118" y1="82" x2="118" y2="148" stroke="#ef4444" strokeWidth="5" />
                <line x1="95" y1="82" x2="215" y2="82" stroke="#94a3b8" strokeWidth="2.5" />
                <line x1="118" y1="148" x2="305" y2="148" stroke="#94a3b8" strokeWidth="2.5" />
              </>
            )}
            <text x="190" y="204" fill="#cbd5e1" fontSize="11" fontWeight="bold" textAnchor="middle" fontFamily="monospace">
              {simKind === 'magnetic_induction' ? `B⃗ maydon chiziqlari · ℰ_max = ${num('emfMax').toFixed(1)} V` : `T = ${num('periodMs').toFixed(2)} ms`}
            </text>
          </g>
        );
      }

      case 'harmonic_oscillator':
      case 'resonance_damping':
      case 'wave_propagation': {
        if (simKind === 'wave_propagation') {
          const phase = num('phase', 0);
          const ampPx = Math.min(55, num('ampCm', 6) * 3.5);
          const pts = Array.from({ length: 60 }, (_, i) => {
            const x = 35 + i * 5.5;
            const y = 115 - ampPx * Math.sin(phase - i * 0.26);
            return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
          }).join(' ');
          const probeY = 115 - ampPx * Math.sin(phase - 24 * 0.26);
          return (
            <g>
              <line x1="30" y1="115" x2="370" y2="115" stroke="#334155" strokeDasharray="4 4" />
              <path d={pts} fill="none" stroke="#38bdf8" strokeWidth="3.5" />
              <circle cx={35 + 24 * 5.5} cy={probeY} r="7" fill="#f59e0b" stroke="#fff" strokeWidth="2" />
              <text x="200" y="196" fill="#bae6fd" fontSize="11" fontWeight="bold" textAnchor="middle" fontFamily="monospace">
                λ = v / f = {num('lambda').toFixed(2)} m
              </text>
            </g>
          );
        }
        const disp = simKind === 'harmonic_oscillator' ? num('xCurCm', 6) * 3 : Math.cos(num('phase', 0)) * Math.min(55, num('ampCur', 5) * 6);
        const massX = 215 + Math.max(-70, Math.min(80, disp));
        const coils = 8;
        const springStart = 60;
        const seg = (massX - 26 - springStart) / coils;
        const springPath =
          `M${springStart},118 ` +
          Array.from({ length: coils }, (_, i) => `L${(springStart + (i + 0.5) * seg).toFixed(1)},${i % 2 === 0 ? 102 : 134}`).join(' ') +
          ` L${(massX - 26).toFixed(1)},118`;
        return (
          <g>
            <rect x="46" y="75" width="14" height="86" rx="3" fill="#64748b" />
            <line x1="46" y1="160" x2="355" y2="160" stroke="#475569" strokeWidth="2.5" />
            <line x1="215" y1="65" x2="215" y2="175" stroke="#fbbf24" strokeDasharray="4 3" />
            <path d={springPath} fill="none" stroke="#38bdf8" strokeWidth="3" strokeLinejoin="round" />
            <rect x={massX - 26} y="92" width="52" height="52" rx="9" fill="#4f46e5" stroke="#c7d2fe" strokeWidth="2" />
            <text x="215" y="52" fill="#fde68a" fontSize="10" fontWeight="bold" textAnchor="middle">x = 0 (muvozanat)</text>
          </g>
        );
      }

      case 'snell_refraction':
      case 'thin_lens_optics':
      case 'double_slit_interference':
      case 'polarization_malus': {
        if (simKind === 'snell_refraction') {
          const aRad = (num('alpha', 35) * Math.PI) / 180;
          const gRad = (num('gamma', 22) * Math.PI) / 180;
          const tir = bool('tir');
          const R = 85;
          return (
            <g>
              <rect x="30" y="110" width="340" height="85" rx="6" fill="rgba(56, 189, 248, 0.2)" />
              <line x1="30" y1="110" x2="370" y2="110" stroke="#94a3b8" strokeWidth="2" />
              <line x1="200" y1="25" x2="200" y2="195" stroke="#64748b" strokeDasharray="4 4" />
              {/* Incident ray */}
              <line x1={200 - R * Math.sin(aRad)} y1={110 - R * Math.cos(aRad)} x2="200" y2="110" stroke="#ef4444" strokeWidth="3.5" />
              {/* Reflected ray */}
              <line x1="200" y1="110" x2={200 + R * Math.sin(aRad)} y2={110 - R * Math.cos(aRad)} stroke="#fb7185" strokeWidth={tir ? 4 : 2} />
              {/* Refracted ray */}
              {!tir && (
                <line x1="200" y1="110" x2={200 + R * Math.sin(gRad)} y2={110 + R * Math.cos(gRad)} stroke="#10b981" strokeWidth="3.5" />
              )}
              <text x="52" y="98" fill="#cbd5e1" fontSize="11" fontWeight="bold">n₁ = {num('n1').toFixed(2)}</text>
              <text x="52" y="132" fill="#7dd3fc" fontSize="11" fontWeight="bold">n₂ = {num('n2').toFixed(2)}</text>
            </g>
          );
        }
        if (simKind === 'thin_lens_optics') {
          const F = num('F', 12);
          const d = Math.max(4, num('d', 24));
          const f = num('f', 24);
          const mag = num('mag', 1);
          const isPlate = bool('isPlate') || Math.abs(F) < 0.5;
          const atFocus = !isPlate && bool('atFocus');
          const isReal = !isPlate && !atFocus && bool('isReal');
          const effImgDist = atFocus ? d : Math.min(80, Math.abs(f));
          const maxDist = Math.max(d, Math.abs(F), effImgDist, 18);
          const scale = Math.min(2.4, 150 / maxDist);
          const cx = 200;
          const cy = 115;
          const objX = cx - d * scale;
          const imgX = cx + (f >= 0 ? Math.min(80, f) : -Math.min(80, Math.abs(f))) * scale;
          const rawObjH = num('h', 4) * 6.5;
          const hScale = !atFocus && mag * rawObjH > 66 ? 66 / (mag * rawObjH) : 1;
          const objH = Math.max(10, rawObjH * hScale);
          const imgH = Math.min(68, mag * objH);
          const objTipY = cy - objH;
          const imgTipY = isReal ? cy + imgH : cy - imgH;

          // Clip a ray starting at (x0, y0) with slope m (dy/dx) for x >= x0 into [25..375] x [20..205]
          const clipForwardRay = (x0: number, y0: number, slope: number) => {
            let dx = 372 - x0;
            const yAtRight = y0 + slope * dx;
            if (yAtRight > 202 && slope > 1e-6) dx = (202 - y0) / slope;
            if (yAtRight < 22 && slope < -1e-6) dx = (22 - y0) / slope;
            return { x2: x0 + Math.max(0, dx), y2: y0 + slope * Math.max(0, dx) };
          };

          const m1 = isPlate ? 0 : objH / (F * scale);
          const m2 = objH / (d * scale);
          const ray1Out = clipForwardRay(cx, objTipY, m1);
          const ray2Out = clipForwardRay(cx, cy, m2);
          const focAbsPx = Math.abs(F) * scale;

          return (
            <g>
              <line x1="25" y1={cy} x2="375" y2={cy} stroke="#64748b" strokeWidth="1.5" />
              {/* Focal markers */}
              {!isPlate && focAbsPx >= 6 && (
                <>
                  <circle cx={cx - focAbsPx} cy={cy} r="2.6" fill="#94a3b8" />
                  <text x={cx - focAbsPx} y={cy + 14} fill="#94a3b8" fontSize="9.5" textAnchor="middle">F</text>
                  <circle cx={cx + focAbsPx} cy={cy} r="2.6" fill="#94a3b8" />
                  <text x={cx + focAbsPx} y={cy + 14} fill="#94a3b8" fontSize="9.5" textAnchor="middle">F</text>
                </>
              )}
              {/* Lens / Glass Plate */}
              {isPlate ? (
                <rect x={cx - 4} y={cy - 68} width="8" height="136" rx="2" fill="rgba(56, 189, 248, 0.22)" stroke="#38bdf8" strokeWidth="2" />
              ) : F > 0 ? (
                <ellipse cx={cx} cy={cy} rx="9" ry="68" fill="rgba(56, 189, 248, 0.25)" stroke="#38bdf8" strokeWidth="2.5" />
              ) : (
                <path
                  d={`M ${cx - 8} ${cy - 68} L ${cx + 8} ${cy - 68} Q ${cx + 2} ${cy} ${cx + 8} ${cy + 68} L ${cx - 8} ${cy + 68} Q ${cx - 2} ${cy} ${cx - 8} ${cy - 68} Z`}
                  fill="rgba(56, 189, 248, 0.22)"
                  stroke="#38bdf8"
                  strokeWidth="2.3"
                />
              )}
              {/* Object */}
              <line x1={objX} y1={cy} x2={objX} y2={objTipY} stroke="#10b981" strokeWidth="3.5" />
              <circle cx={objX} cy={objTipY} r="4" fill="#10b981" />
              {/* Ray 1: Parallel incident -> refracted through focus */}
              <line x1={objX} y1={objTipY} x2={cx} y2={objTipY} stroke="#f59e0b" strokeWidth="1.8" />
              <line x1={cx} y1={objTipY} x2={ray1Out.x2} y2={ray1Out.y2} stroke="#f59e0b" strokeWidth="1.8" />
              {/* Ray 2: Through optical center undeviated */}
              <line x1={objX} y1={objTipY} x2={ray2Out.x2} y2={ray2Out.y2} stroke="#38bdf8" strokeWidth="1.8" />
              {/* Virtual backward ray extensions when f < 0 */}
              {!isPlate && !atFocus && !isReal && (
                <>
                  <line x1={cx} y1={objTipY} x2={imgX} y2={imgTipY} stroke="#f59e0b" strokeWidth="1.5" strokeDasharray="4 3" opacity="0.85" />
                  {imgX < objX && (
                    <line x1={objX} y1={objTipY} x2={imgX} y2={imgTipY} stroke="#38bdf8" strokeWidth="1.5" strokeDasharray="4 3" opacity="0.85" />
                  )}
                </>
              )}
              {/* Image */}
              {!isPlate && !atFocus && (
                <>
                  <line x1={imgX} y1={cy} x2={imgX} y2={imgTipY} stroke="#fb7185" strokeWidth="3.5" strokeDasharray={isReal ? undefined : '4 3'} />
                  <circle cx={imgX} cy={imgTipY} r="4" fill="#fb7185" />
                </>
              )}
            </g>
          );
        }
        if (simKind === 'double_slit_interference') {
          const col = str('colorHex', '#10b981');
          const spacing = Math.max(12, Math.min(44, num('fringeMm', 2) * 8));
          return (
            <g>
              <line x1="120" y1="35" x2="120" y2="92" stroke="#94a3b8" strokeWidth="5" />
              <line x1="120" y1="102" x2="120" y2="128" stroke="#94a3b8" strokeWidth="5" />
              <line x1="120" y1="138" x2="120" y2="195" stroke="#94a3b8" strokeWidth="5" />
              {[0, 1, 2].map((w) => (
                <line key={w} x1={45 + w * 24} y1="60" x2={45 + w * 24} y2="170" stroke={col} strokeWidth="2.5" />
              ))}
              {/* Interference Fringes on Screen */}
              <rect x="305" y="35" width="24" height="160" rx="4" fill="#0f172a" stroke="#64748b" />
              {[-3, -2, -1, 0, 1, 2, 3].map((m) => {
                const y = 115 + m * spacing;
                if (y < 42 || y > 188) return null;
                return <rect key={m} x="307" y={y - 4} width="20" height="8" rx="2" fill={col} opacity={1 - Math.abs(m) * 0.18} />;
              })}
            </g>
          );
        }
        // polarization_malus
        const cos2 = num('cos2', 0.5);
        return (
          <g>
            <line x1="35" y1="115" x2="140" y2="115" stroke="#facc15" strokeWidth="8" opacity="0.9" />
            <ellipse cx="145" cy="115" rx="16" ry="52" fill="rgba(30, 41, 59, 0.85)" stroke="#38bdf8" strokeWidth="2.5" />
            <line x1="145" y1="68" x2="145" y2="162" stroke="#38bdf8" strokeWidth="2" />
            <line x1="161" y1="115" x2="245" y2="115" stroke="#facc15" strokeWidth="6" opacity="0.85" />
            <ellipse cx="255" cy="115" rx="16" ry="52" fill="rgba(30, 41, 59, 0.85)" stroke="#10b981" strokeWidth="2.5" />
            <line x1="271" y1="115" x2="365" y2="115" stroke="#facc15" strokeWidth={Math.max(1, 7 * cos2)} opacity={Math.max(0.08, cos2)} />
            <text x="255" y="186" fill="#6ee7b7" fontSize="11" fontWeight="bold" textAnchor="middle">θ = {num('theta')}°</text>
          </g>
        );
      }

      case 'relativistic_kinematics':
      case 'relativistic_energy': {
        const gamma = Math.max(1, num('gamma', 1.25));
        const shipW = Math.max(26, 150 / gamma);
        return (
          <g>
            {/* Stationary reference ship */}
            <rect x="95" y="55" width="150" height="32" rx="14" fill="none" stroke="#64748b" strokeDasharray="4 3" />
            <text x="170" y="75" fill="#94a3b8" fontSize="10" textAnchor="middle">Tinch holat l₀</text>
            {/* Relativistic contracted ship */}
            <rect x={170 - shipW / 2} y="118" width={shipW} height="36" rx="14" fill="#4f46e5" stroke="#38bdf8" strokeWidth="2.5" />
            <text x="170" y="182" fill="#bae6fd" fontSize="11" fontWeight="bold" textAnchor="middle" fontFamily="monospace">
              β = {num('beta').toFixed(2)}c · γ = {gamma.toFixed(2)}
            </text>
          </g>
        );
      }

      case 'photoelectric_effect': {
        const col = str('colorHex', '#8b5cf6');
        const emitted = bool('emitted');
        return (
          <g>
            {/* Vacuum tube */}
            <rect x="85" y="55" width="230" height="120" rx="45" fill="rgba(15, 23, 42, 0.8)" stroke="#94a3b8" strokeWidth="2.5" />
            {/* Cathode & Anode */}
            <rect x="115" y="78" width="10" height="74" rx="3" fill="#cbd5e1" />
            <rect x="275" y="78" width="10" height="74" rx="3" fill="#f59e0b" />
            {/* Incoming Photons */}
            {[0, 1, 2].map((i) => (
              <line key={i} x1={40} y1={42 + i * 18} x2="115" y2={92 + i * 18} stroke={col} strokeWidth="2.5" strokeDasharray="4 2" />
            ))}
            {/* Emitted Photoelectrons */}
            {emitted &&
              [0, 1, 2, 3].map((e) => {
                const ex = 132 + ((timeSeconds * 80 + e * 36) % 136);
                return <circle key={e} cx={ex} cy={90 + e * 16} r="4.5" fill="#10b981" />;
              })}
            <text x="200" y="198" fill={emitted ? '#6ee7b7' : '#fda4af'} fontSize="11" fontWeight="bold" textAnchor="middle">
              {emitted ? `Fotoelektronlar E_k,max = ${num('ekMax').toFixed(2)} eV` : 'Qizil chegaradan past: elektron chiqmaydi'}
            </text>
          </g>
        );
      }

      case 'bohr_atom_levels': {
        const nLow = num('nLow', 2);
        const nHigh = num('nHigh', 3);
        const col = str('colorHex', '#38bdf8');
        return (
          <g>
            <circle cx="155" cy="115" r="7" fill="#ef4444" />
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <circle
                key={n}
                cx="155"
                cy="115"
                r={14 + n * 12}
                fill="none"
                stroke={n === nLow || n === nHigh ? '#e2e8f0' : '#334155'}
                strokeWidth={n === nLow || n === nHigh ? 1.8 : 1}
              />
            ))}
            <circle cx={155 + 14 + nHigh * 12} cy="115" r="5.5" fill="#38bdf8" />
            <line x1={155 + 14 + nHigh * 12} y1="115" x2={155 + 14 + nLow * 12} y2="115" stroke={col} strokeWidth="3" />
            <path d="M260,115 Q272,102 284,115 T308,115 T332,115 T356,115" fill="none" stroke={col} strokeWidth="3" />
            <text x="308" y="96" fill="#e2e8f0" fontSize="11" fontWeight="bold" textAnchor="middle" fontFamily="monospace">
              λ = {num('lambdaNm').toFixed(0)} nm
            </text>
          </g>
        );
      }

      case 'radioactive_decay': {
        const activeCount = Math.round(num('pct', 50));
        return (
          <g>
            {Array.from({ length: 100 }, (_, idx) => {
              const row = Math.floor(idx / 10);
              const col = idx % 10;
              // Deterministic pseudo-random threshold per nucleus so decay looks natural & reproducible
              const rank = ((idx * 37 + 13) % 100) + 1;
              const alive = rank <= activeCount;
              return (
                <circle
                  key={idx}
                  cx={110 + col * 20}
                  cy={30 + row * 17}
                  r="6"
                  fill={alive ? '#10b981' : '#334155'}
                  stroke={alive ? '#6ee7b7' : '#475569'}
                  strokeWidth="1"
                />
              );
            })}
          </g>
        );
      }

      case 'math_trig_toolkit': {
        const c = Math.max(1, num('c', 20));
        const oppA = num('oppA', 10);
        const adjB = num('adjB', 17.32);
        const alpha = num('alpha', 30);
        const scale = 128 / c;
        const ox = 72;
        const oy = 178;
        const tx = Math.min(345, ox + adjB * scale);
        const ty = Math.max(30, oy - oppA * scale);
        return (
          <g>
            {/* Coordinate baseline */}
            <line x1="40" y1={oy} x2="365" y2={oy} stroke="#334155" strokeWidth="1.5" />
            {/* Right-angle marker at (tx, oy) */}
            <polyline
              points={`${Math.max(ox + 4, tx - 11)},${oy} ${Math.max(ox + 4, tx - 11)},${Math.min(oy - 4, Math.max(ty, oy - 11))} ${tx},${Math.min(oy - 4, Math.max(ty, oy - 11))}`}
              fill="none"
              stroke="#94a3b8"
              strokeWidth="1.5"
            />
            {/* Adjacent b = c cos(alpha) */}
            <line x1={ox} y1={oy} x2={tx} y2={oy} stroke="#38bdf8" strokeWidth="3.5" strokeLinecap="round" />
            {/* Opposite a = c sin(alpha) */}
            <line x1={tx} y1={oy} x2={tx} y2={ty} stroke="#10b981" strokeWidth="3.5" strokeLinecap="round" />
            {/* Hypotenuse c */}
            <line x1={ox} y1={oy} x2={tx} y2={ty} stroke="#f59e0b" strokeWidth="4" strokeLinecap="round" />
            <circle cx={tx} cy={ty} r="4.5" fill="#f59e0b" />
            <text x={(ox + tx) / 2} y={oy + 18} fill="#7dd3fc" fontSize="11" fontWeight="bold" textAnchor="middle" fontFamily="monospace">
              b = c·cosα = {adjB.toFixed(1)} N
            </text>
            <text x={Math.min(392, tx + 8)} y={(oy + ty) / 2} fill="#6ee7b7" fontSize="11" fontWeight="bold" fontFamily="monospace">
              a = {oppA.toFixed(1)} N
            </text>
            <text x={Math.max(55, (ox + tx) / 2 - 14)} y={Math.max(24, (oy + ty) / 2 - 10)} fill="#fde68a" fontSize="11.5" fontWeight="bold" textAnchor="end" fontFamily="monospace">
              c = {c} N (α={alpha}°)
            </text>
          </g>
        );
      }

      case 'rotational_statics': {
        const tiltDeg = num('tiltDeg', 0);
        const d1 = num('d1', 0.8);
        const d2 = num('d2', 1.2);
        const balanced = bool('balanced');
        const px1 = 200 - d1 * 62;
        const px2 = 200 + d2 * 62;
        return (
          <g>
            {/* Base & Fulcrum Pivot */}
            <line x1="60" y1="184" x2="340" y2="184" stroke="#475569" strokeWidth="3" />
            <polygon points="200,122 182,184 218,184" fill="#334155" stroke="#94a3b8" strokeWidth="2" />
            {/* Reaction vector N at pivot */}
            <line x1="200" y1="122" x2="200" y2="74" stroke="#38bdf8" strokeWidth="2.5" strokeLinecap="round" />
            <text x="206" y="82" fill="#7dd3fc" fontSize="9.5" fontWeight="bold">N={num('reactionN').toFixed(0)}N</text>
            {/* Rotating Lever Beam */}
            <g transform={`rotate(${tiltDeg.toFixed(1)} 200 122)`}>
              <rect
                x="44"
                y="116"
                width="312"
                height="10"
                rx="4"
                fill={balanced ? '#10b981' : '#6366f1'}
                stroke={balanced ? '#a7f3d0' : '#c7d2fe'}
                strokeWidth="1.5"
              />
              <circle cx="200" cy="121" r="4" fill="#f8fafc" />
              {/* Left Mass m1 */}
              <line x1={px1} y1="126" x2={px1} y2="148" stroke="#cbd5e1" strokeWidth="2" />
              <rect x={px1 - 18} y="148" width="36" height="26" rx="5" fill="#f59e0b" stroke="#fde68a" strokeWidth="1.5" />
              <text x={px1} y="165" fill="#0f172a" fontSize="10" fontWeight="bold" textAnchor="middle">{num('m1')}kg</text>
              {/* Right Mass m2 */}
              <line x1={px2} y1="126" x2={px2} y2="148" stroke="#cbd5e1" strokeWidth="2" />
              <rect x={px2 - 18} y="148" width="36" height="26" rx="5" fill="#38bdf8" stroke="#bae6fd" strokeWidth="1.5" />
              <text x={px2} y="165" fill="#0f172a" fontSize="10" fontWeight="bold" textAnchor="middle">4kg</text>
            </g>
            <text x="200" y="34" fill={balanced ? '#6ee7b7' : '#fde68a'} fontSize="11" fontWeight="bold" textAnchor="middle" fontFamily="monospace">
              M₁ = {num('M1').toFixed(1)} N·m {balanced ? '=' : '≠'} M₂ = {num('M2').toFixed(1)} N·m
            </text>
          </g>
        );
      }

      case 'universal_gravitation': {
        const rKm = Math.max(6400, num('rKm', 8000));
        const orbR = Math.min(84, 34 + ((rKm - 6400) / 12800) * 50);
        const ang = num('angleRad', 0.8);
        const cx = 200;
        const cy = 112;
        const sx = cx + orbR * Math.cos(ang);
        const sy = cy - orbR * Math.sin(ang);
        const ux = -Math.cos(ang);
        const uy = Math.sin(ang);
        const tx = -Math.sin(ang);
        const ty = -Math.cos(ang);
        return (
          <g>
            {/* Orbit Circle */}
            <circle cx={cx} cy={cy} r={orbR} fill="none" stroke="#475569" strokeWidth="1.8" strokeDasharray="5 4" />
            {/* Planet */}
            <circle cx={cx} cy={cy} r="28" fill="#2563eb" stroke="#60a5fa" strokeWidth="2.5" />
            <circle cx={cx - 7} cy={cy - 6} r="7" fill="#10b981" opacity="0.7" />
            <text x={cx} y={cy + 4} fill="#fff" fontSize="10" fontWeight="bold" textAnchor="middle">M</text>
            {/* Centripetal Gravity Vector F_g */}
            <line x1={sx} y1={sy} x2={sx + ux * 22} y2={sy + uy * 22} stroke="#fb7185" strokeWidth="2.5" strokeLinecap="round" />
            {/* Tangential Orbital Velocity Vector v */}
            <line x1={sx} y1={sy} x2={sx + tx * 28} y2={sy + ty * 28} stroke="#10b981" strokeWidth="2.5" strokeLinecap="round" />
            {/* Satellite */}
            <circle cx={sx} cy={sy} r="6.5" fill="#f59e0b" stroke="#fff" strokeWidth="1.8" />
            <text x="200" y="206" fill="#cbd5e1" fontSize="11" fontWeight="bold" textAnchor="middle" fontFamily="monospace">
              g(h) = {num('gH').toFixed(2)} m/s² · v = {num('vOrbKms').toFixed(2)} km/s
            </text>
          </g>
        );
      }

      case 'humidity_surface_tension': {
        const hMm = num('hMm', 29.2);
        const rMm = num('rMm', 0.5);
        const phi = num('phi', 60);
        const tubeHalf = Math.max(5, Math.min(18, rMm * 9));
        const waterBaseY = 152;
        const risePx = Math.max(8, Math.min(95, hMm * 1.25));
        const meniscusY = waterBaseY - risePx;
        const dropletCount = Math.max(3, Math.round((phi / 100) * 14));
        return (
          <g>
            {/* Vapor droplets representing relative humidity phi */}
            {Array.from({ length: dropletCount }, (_, i) => (
              <circle
                key={i}
                cx={92 + ((i * 29) % 216)}
                cy={32 + ((i * 19) % 34)}
                r="2.8"
                fill="#7dd3fc"
                opacity={0.35 + (phi / 200)}
              />
            ))}
            {/* Outer Beaker */}
            <rect x="95" y="88" width="210" height="104" rx="8" fill="none" stroke="#94a3b8" strokeWidth="2.5" />
            <rect x="97" y={waterBaseY} width="206" height={190 - waterBaseY} rx="6" fill="rgba(14, 165, 233, 0.3)" />
            <line x1="97" y1={waterBaseY} x2="303" y2={waterBaseY} stroke="#38bdf8" strokeWidth="2" />
            {/* Capillary Column */}
            <rect
              x={200 - tubeHalf}
              y={meniscusY}
              width={tubeHalf * 2}
              height={186 - meniscusY}
              fill="rgba(56, 189, 248, 0.55)"
            />
            {/* Concave Wetting Meniscus */}
            <path
              d={`M ${200 - tubeHalf} ${meniscusY - 3} Q 200 ${meniscusY + 5} ${200 + tubeHalf} ${meniscusY - 3}`}
              fill="none"
              stroke="#e0f2fe"
              strokeWidth="2.2"
            />
            {/* Glass Capillary Walls */}
            <line x1={200 - tubeHalf} y1="36" x2={200 - tubeHalf} y2="184" stroke="#e2e8f0" strokeWidth="2.2" />
            <line x1={200 + tubeHalf} y1="36" x2={200 + tubeHalf} y2="184" stroke="#e2e8f0" strokeWidth="2.2" />
            <text x={208 + tubeHalf} y={(meniscusY + waterBaseY) / 2} fill="#6ee7b7" fontSize="11" fontWeight="bold" fontFamily="monospace">
              h = {hMm.toFixed(1)} mm
            </text>
            <text x="108" y="76" fill="#bae6fd" fontSize="10.5" fontWeight="bold" fontFamily="monospace">
              φ = {phi.toFixed(0)}%
            </text>
          </g>
        );
      }

      case 'solids_elasticity_young': {
        const sMm2 = num('sMm2', 30);
        const dLMm = num('deltaLMm', 4);
        const high = bool('highStress');
        const barH = Math.max(16, Math.min(44, 12 + sMm2 * 0.32));
        const baseW = 185;
        const extPx = Math.min(55, dLMm * 4.5);
        return (
          <g>
            {/* Left Fixed Clamp Wall */}
            <rect x="44" y="56" width="16" height="108" rx="3" fill="#475569" stroke="#94a3b8" strokeWidth="1.5" />
            {/* Reference undeformed dashed outline */}
            <rect
              x="60"
              y={110 - barH / 2}
              width={baseW}
              height={barH}
              fill="none"
              stroke="#64748b"
              strokeDasharray="4 3"
            />
            {/* Stretched Specimen Rod */}
            <rect
              x="60"
              y={110 - barH / 2}
              width={baseW + extPx}
              height={barH}
              rx="3"
              fill={high ? '#e11d48' : '#4f46e5'}
              stroke={high ? '#fda4af' : '#a5b4fc'}
              strokeWidth="2"
            />
            {/* Tensile Force Vector F */}
            <line
              x1={64 + baseW + extPx}
              y1="110"
              x2={Math.min(378, 112 + baseW + extPx)}
              y2="110"
              stroke="#10b981"
              strokeWidth="4"
              strokeLinecap="round"
            />
            <text x="200" y="192" fill="#e2e8f0" fontSize="11" fontWeight="bold" textAnchor="middle" fontFamily="monospace">
              σ = {num('stressMpa').toFixed(0)} MPa · Δl = {dLMm.toFixed(2)} mm
            </text>
          </g>
        );
      }

      case 'kirchhoff_networks': {
        const I1 = num('I1', 1.8);
        const I2 = num('I2', 0.2);
        const I3 = num('I3', 2.0);
        return (
          <g>
            {/* Left & Right Rectangular Loops sharing Central Branch A-B at x=200 */}
            <rect x="65" y="42" width="135" height="132" fill="none" stroke="#94a3b8" strokeWidth="2.8" />
            <rect x="200" y="42" width="135" height="132" fill="none" stroke="#94a3b8" strokeWidth="2.8" />
            {/* Node A (top) and Node B (bottom) */}
            <circle cx="200" cy="42" r="5" fill="#f59e0b" stroke="#fff" strokeWidth="1.5" />
            <text x="200" y="28" fill="#fde68a" fontSize="11" fontWeight="bold" textAnchor="middle">A tugun (I₁+I₂=I₃)</text>
            <circle cx="200" cy="174" r="5" fill="#38bdf8" stroke="#fff" strokeWidth="1.5" />
            {/* E1 on left, E2 on right */}
            <rect x="53" y="94" width="24" height="28" fill="#0f172a" />
            <line x1="55" y1="102" x2="75" y2="102" stroke="#10b981" strokeWidth="3.5" />
            <line x1="59" y1="114" x2="71" y2="114" stroke="#94a3b8" strokeWidth="2.5" />
            <text x="46" y="112" fill="#6ee7b7" fontSize="9.5" fontWeight="bold" textAnchor="end">ℰ₁={num('E1')}V</text>

            <rect x="323" y="94" width="24" height="28" fill="#0f172a" />
            <line x1="325" y1="102" x2="345" y2="102" stroke="#10b981" strokeWidth="3.5" />
            <line x1="329" y1="114" x2="341" y2="114" stroke="#94a3b8" strokeWidth="2.5" />
            <text x="352" y="112" fill="#6ee7b7" fontSize="9.5" fontWeight="bold">ℰ₂={num('E2')}V</text>

            {/* R1, R2, R3 */}
            <rect x="108" y="32" width="48" height="20" rx="4" fill="#4f46e5" stroke="#c7d2fe" strokeWidth="1.5" />
            <text x="132" y="46" fill="#fff" fontSize="9.5" fontWeight="bold" textAnchor="middle">R₁=4Ω</text>
            <rect x="244" y="32" width="48" height="20" rx="4" fill="#0ea5e9" stroke="#bae6fd" strokeWidth="1.5" />
            <text x="268" y="46" fill="#fff" fontSize="9.5" fontWeight="bold" textAnchor="middle">R₂=6Ω</text>
            <rect x="188" y="84" width="24" height="48" rx="4" fill="#f59e0b" stroke="#fde68a" strokeWidth="1.5" />
            <text x="200" y="112" fill="#0f172a" fontSize="9.5" fontWeight="bold" textAnchor="middle">R₃</text>

            <text x="200" y="204" fill="#e2e8f0" fontSize="10.5" fontWeight="bold" textAnchor="middle" fontFamily="monospace">
              I₁={I1.toFixed(2)}A · I₂={I2.toFixed(2)}A · I₃={I3.toFixed(2)}A
            </text>
          </g>
        );
      }

      case 'current_in_media_electrolysis': {
        const massG = num('massG', 1.98);
        const coatW = Math.min(14, 2 + massG * 1.4);
        return (
          <g>
            {/* Electrolytic Bath */}
            <rect x="95" y="58" width="210" height="122" rx="10" fill="none" stroke="#94a3b8" strokeWidth="2.5" />
            <rect x="98" y="84" width="204" height="93" rx="7" fill="rgba(14, 165, 233, 0.28)" />
            {/* Anode (+) on left */}
            <rect x="130" y="68" width="16" height="94" rx="3" fill="#ef4444" stroke="#fca5a5" strokeWidth="1.5" />
            <text x="138" y="52" fill="#fca5a5" fontSize="11" fontWeight="bold" textAnchor="middle">Anod (+)</text>
            {/* Cathode (-) on right with growing deposited metal layer */}
            <rect x={254 - coatW} y="86" width={coatW} height="76" rx="2" fill="#f59e0b" />
            <rect x="254" y="68" width="16" height="94" rx="3" fill="#3b82f6" stroke="#93c5fd" strokeWidth="1.5" />
            <text x="262" y="52" fill="#93c5fd" fontSize="11" fontWeight="bold" textAnchor="middle">Katod (−)</text>
            {/* Drifting positive cations -> cathode */}
            {[0, 1, 2].map((i) => {
              const ix = 160 + (((timeSeconds * 36 + i * 28) % 78 + 78) % 78);
              return (
                <g key={i}>
                  <circle cx={ix} cy={104 + i * 24} r="7" fill="#10b981" />
                  <text x={ix} y={108 + i * 24} fill="#fff" fontSize="9" fontWeight="bold" textAnchor="middle">+</text>
                </g>
              );
            })}
            <text x="200" y="204" fill="#fde68a" fontSize="11" fontWeight="bold" textAnchor="middle" fontFamily="monospace">
              m = k·I·t = {massG.toFixed(2)} g (q = {num('chargeC').toFixed(0)} C)
            </text>
          </g>
        );
      }

      case 'ac_transformer_lab': {
        return (
          <g>
            {/* Closed Laminated Iron Core */}
            <rect x="115" y="48" width="120" height="118" rx="10" fill="none" stroke="#64748b" strokeWidth="14" />
            <rect x="115" y="48" width="120" height="118" rx="10" fill="none" stroke="#38bdf8" strokeWidth="1.6" strokeDasharray="5 3" />
            {/* Primary Winding N1 (left limb) */}
            {[0, 1, 2, 3].map((i) => (
              <line key={i} x1="103" y1={72 + i * 20} x2="127" y2={78 + i * 20} stroke="#f59e0b" strokeWidth="3.5" strokeLinecap="round" />
            ))}
            {/* Secondary Winding N2 (right limb) */}
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <line key={i} x1="223" y1={66 + i * 15} x2="247" y2={71 + i * 15} stroke="#10b981" strokeWidth="3.2" strokeLinecap="round" />
            ))}
            {/* AC Source on left */}
            <circle cx="58" cy="107" r="18" fill="#0f172a" stroke="#f59e0b" strokeWidth="2.2" />
            <path d="M 48 107 Q 53 99 58 107 T 68 107" fill="none" stroke="#fde68a" strokeWidth="2.2" />
            <line x1="58" y1="89" x2="105" y2="72" stroke="#94a3b8" strokeWidth="2" />
            <line x1="58" y1="125" x2="105" y2="138" stroke="#94a3b8" strokeWidth="2" />
            {/* RLC Load on right */}
            <line x1="246" y1="68" x2="338" y2="68" stroke="#94a3b8" strokeWidth="2" />
            <line x1="246" y1="146" x2="338" y2="146" stroke="#94a3b8" strokeWidth="2" />
            <rect x="322" y="84" width="32" height="46" rx="5" fill="#4f46e5" stroke="#c7d2fe" strokeWidth="1.8" />
            <text x="338" y="111" fill="#fff" fontSize="10" fontWeight="bold" textAnchor="middle">RLC</text>
            <text x="200" y="202" fill="#e2e8f0" fontSize="11" fontWeight="bold" textAnchor="middle" fontFamily="monospace">
              U₂ = {num('U2').toFixed(0)} V · Z = {num('Z').toFixed(1)} Ω · I₂ = {num('I2').toFixed(2)} A
            </text>
          </g>
        );
      }

      case 'spherical_mirror_lab': {
        const R = num('R', 24);
        const F = num('F', 12);
        const d = Math.max(4, num('d', 36));
        const f = num('f', 18);
        const mag = num('mag', 0.5);
        const isPlane = bool('isPlane') || Math.abs(R) < 1;
        const atFocus = !isPlane && bool('atFocus');
        const isReal = !isPlane && !atFocus && bool('isReal');
        const mx = 235;
        const cy = 115;
        const maxDist = Math.max(d, Math.abs(F) * 2, atFocus ? d : Math.min(75, Math.abs(f)), 20);
        const scale = Math.min(2.6, 155 / maxDist);
        const objX = Math.max(30, mx - d * scale);
        const imgX = isReal
          ? Math.max(28, mx - Math.min(75, f) * scale)
          : Math.min(372, mx + Math.min(62, Math.abs(f)) * scale);
        const rawObjH = num('h', 4) * 6;
        const hScale = !atFocus && mag * rawObjH > 62 ? 62 / (mag * rawObjH) : 1;
        const objH = Math.max(10, Math.min(54, rawObjH * hScale));
        const imgH = Math.max(8, Math.min(62, mag * objH));
        const objTipY = cy - objH;
        const imgTipY = isReal ? cy + imgH : cy - imgH;
        const curveBulge = isPlane ? 0 : R > 0 ? 18 : -18;

        // Clip a reflected ray travelling LEFT from (x0, y0) with dy/dxLeft = slopeLeft into [24..x0] x [22..202]
        const clipReflectedLeftRay = (x0: number, y0: number, slopeLeft: number) => {
          let dxLeft = x0 - 24;
          const yAtLeft = y0 + slopeLeft * dxLeft;
          if (yAtLeft > 202 && slopeLeft > 1e-6) dxLeft = (202 - y0) / slopeLeft;
          if (yAtLeft < 22 && slopeLeft < -1e-6) dxLeft = (22 - y0) / slopeLeft;
          const safeDx = Math.max(0, dxLeft);
          return { x2: x0 - safeDx, y2: y0 + slopeLeft * safeDx };
        };

        // Ray 1 (incident parallel to axis at y = objTipY): reflects through focal point (mx - F*scale, cy)
        // Use exact image intersection slope when !atFocus & !isPlane so clipped visual coords align cleanly
        const mRefl1 = isPlane
          ? 0
          : atFocus
          ? objH / (F * scale)
          : isReal
          ? (imgTipY - objTipY) / Math.max(1, mx - imgX)
          : (objTipY - imgTipY) / Math.max(1, imgX - mx);
        // Ray 2 (incident on pole (mx, cy)): reflects symmetrically with dy/dxLeft = +objH / (mx - objX)
        const mRefl2 = atFocus
          ? mRefl1
          : isReal
          ? (imgTipY - cy) / Math.max(1, mx - imgX)
          : isPlane
          ? objH / Math.max(1, mx - objX)
          : (cy - imgTipY) / Math.max(1, imgX - mx);
        const refl1Out = clipReflectedLeftRay(mx, objTipY, mRefl1);
        const refl2Out = clipReflectedLeftRay(mx, cy, mRefl2);
        const focX = Math.max(26, Math.min(374, mx - F * scale));

        return (
          <g>
            {/* Principal Optical Axis */}
            <line x1="24" y1={cy} x2="376" y2={cy} stroke="#64748b" strokeWidth="1.5" />
            {/* Reflective Mirror Surface */}
            <path
              d={`M ${mx - curveBulge} ${cy - 68} Q ${mx + curveBulge * 0.5} ${cy} ${mx - curveBulge} ${cy + 68}`}
              fill="none"
              stroke="#38bdf8"
              strokeWidth="3.5"
              strokeLinecap="round"
            />
            {!isPlane && (
              <>
                <circle cx={focX} cy={cy} r="3" fill="#fde68a" />
                <text x={focX} y={cy + 14} fill="#fde68a" fontSize="9.5" textAnchor="middle">F</text>
              </>
            )}
            {/* Object Arrow */}
            <line x1={objX} y1={cy} x2={objX} y2={objTipY} stroke="#10b981" strokeWidth="3.5" />
            <circle cx={objX} cy={objTipY} r="4" fill="#10b981" />
            {/* Incident Parallel Ray & Pole Ray */}
            <line x1={objX} y1={objTipY} x2={mx} y2={objTipY} stroke="#f59e0b" strokeWidth="1.8" />
            <line x1={objX} y1={objTipY} x2={mx} y2={cy} stroke="#38bdf8" strokeWidth="1.8" />
            {/* Real Reflected Rays (always reflected back into real space x < mx!) */}
            <line x1={mx} y1={objTipY} x2={refl1Out.x2} y2={refl1Out.y2} stroke="#f59e0b" strokeWidth="1.7" />
            <line x1={mx} y1={cy} x2={refl2Out.x2} y2={refl2Out.y2} stroke="#38bdf8" strokeWidth="1.7" />
            {/* Virtual backward dashed ray extensions behind mirror when f < 0 (virtual image) */}
            {!atFocus && !isReal && (
              <>
                <line
                  x1={mx}
                  y1={objTipY}
                  x2={imgX}
                  y2={imgTipY}
                  stroke="#f59e0b"
                  strokeWidth="1.5"
                  strokeDasharray="4 3"
                  opacity="0.85"
                />
                <line
                  x1={mx}
                  y1={cy}
                  x2={imgX}
                  y2={imgTipY}
                  stroke="#38bdf8"
                  strokeWidth="1.5"
                  strokeDasharray="4 3"
                  opacity="0.85"
                />
              </>
            )}
            {/* Real or Virtual Image Arrow */}
            {!atFocus && (
              <>
                <line
                  x1={imgX}
                  y1={cy}
                  x2={imgX}
                  y2={imgTipY}
                  stroke="#fb7185"
                  strokeWidth="3.5"
                  strokeDasharray={isReal ? undefined : '4 3'}
                />
                <circle cx={imgX} cy={imgTipY} r="4" fill="#fb7185" />
              </>
            )}
          </g>
        );
      }

      case 'nuclear_fission_fusion': {
        const rodPct = num('rodPct', 50);
        const kFactor = num('kFactor', 1);
        const rodDrop = (rodPct / 100) * 86;
        const neutronDots = Math.min(24, Math.max(4, Math.round(kFactor * 12)));
        return (
          <g>
            {/* Shielded Reactor Core Vessel */}
            <rect x="85" y="42" width="230" height="138" rx="16" fill="#0f172a" stroke="#64748b" strokeWidth="3" />
            {/* Uranium-235 Fuel Assemblies */}
            {[125, 175, 225, 275].map((fx) => (
              <rect key={fx} x={fx - 8} y="74" width="16" height="92" rx="3" fill="#10b981" opacity="0.85" />
            ))}
            {/* Movable Boron/Cadmium Control Rods */}
            {[150, 200, 250].map((rx) => (
              <rect key={rx} x={rx - 5} y="30" width="10" height={24 + rodDrop} rx="2" fill="#f59e0b" stroke="#fde68a" strokeWidth="1" />
            ))}
            {/* Active Chain-Reaction Neutrons */}
            {Array.from({ length: neutronDots }, (_, i) => {
              const nx = 108 + (((i * 31 + timeSeconds * 48) % 184 + 184) % 184);
              const ny = 78 + (((i * 23 + timeSeconds * 35) % 84 + 84) % 84);
              return <circle key={i} cx={nx} cy={ny} r="3.2" fill={kFactor > 1.02 ? '#fb7185' : '#38bdf8'} />;
            })}
            <text x="200" y="204" fill={kFactor > 1.02 ? '#fda4af' : '#6ee7b7'} fontSize="11" fontWeight="bold" textAnchor="middle" fontFamily="monospace">
              k = {kFactor.toFixed(2)} · Sterjenlar = {rodPct.toFixed(0)}% · E = {num('energyGj').toFixed(0)} GJ
            </text>
          </g>
        );
      }
    }
  };

  return (
    <svg
      viewBox="0 0 400 220"
      role="img"
      aria-label={ariaLabel}
      className="h-52 w-full rounded-xl border border-slate-800 bg-slate-950 sm:h-56"
    >
      {renderContent()}
    </svg>
  );
};
