import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PhysicsLabConfig, PhysicsVisual } from '@/domain/entities/Lesson';
import { ALL_PHYSICS_SIM_KINDS, evaluatePhysicsSimulation, getDefaultPhysicsParams } from '@/features/lesson/physicsModels';

const hookState: { slots: unknown[]; index: number } = { slots: [], index: 0 };

vi.mock('framer-motion', () => ({
  useReducedMotion: () => false,
}));

vi.mock('react', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react')>();
  return {
    ...actual,
    useState: <T,>(initial: T | (() => T)): [T, React.Dispatch<React.SetStateAction<T>>] => {
      const slot = hookState.index++;
      if (!(slot in hookState.slots)) {
        hookState.slots[slot] = typeof initial === 'function' ? (initial as () => T)() : initial;
      }
      const setState: React.Dispatch<React.SetStateAction<T>> = (next) => {
        hookState.slots[slot] =
          typeof next === 'function'
            ? (next as (previous: T) => T)(hookState.slots[slot] as T)
            : next;
      };
      return [hookState.slots[slot] as T, setState];
    },
    useMemo: <T,>(factory: () => T) => factory(),
    useEffect: () => undefined,
  };
});

import { PhysicsSceneSvg } from '@/features/lesson/PhysicsSceneSvg';
import { PhysicsVisualDiagram } from '@/features/lesson/PhysicsVisualDiagram';
import { PhysicsVirtualLab } from '@/features/lesson/PhysicsVirtualLab';
import { readLessonPosition, saveLessonPosition } from '@/features/lesson/readingPosition';
import { PHYSICS_LESSONS } from '@/data/datasources/physics';

function expand(node: React.ReactNode): React.ReactNode {
  if (Array.isArray(node)) return node.map(expand);
  if (!React.isValidElement(node)) return node;
  if (typeof node.type === 'function') {
    const fn = node.type as (props: unknown) => React.ReactNode;
    return expand(fn(node.props));
  }
  const props = node.props as { children?: React.ReactNode };
  return props.children === undefined ? node : React.cloneElement(node, {}, expand(props.children));
}

function collectElements(
  node: React.ReactNode,
  predicate: (el: React.ReactElement<Record<string, unknown>>) => boolean,
  acc: React.ReactElement<Record<string, unknown>>[] = [],
) {
  if (Array.isArray(node)) {
    node.forEach((child) => collectElements(child, predicate, acc));
    return acc;
  }
  if (!React.isValidElement(node)) return acc;
  const el = node as React.ReactElement<Record<string, unknown>>;
  if (predicate(el)) acc.push(el);
  if (el.props.children !== undefined) collectElements(el.props.children as React.ReactNode, predicate, acc);
  return acc;
}

function textContent(node: React.ReactNode): string {
  if (node == null || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(textContent).join('');
  if (React.isValidElement(node)) return textContent((node.props as { children?: React.ReactNode }).children);
  return '';
}

const sampleLab: PhysicsLabConfig = {
  simKind: 'newton_dynamics',
  title: 'Nyutonning II qonuni virtual stendi',
  goal: 'Kuch, massa va ishqalanishning tezlanishga ta’sirini tekshiring.',
  formulaLatex: 'a = \\frac{F - \\mu m g}{m}',
  predictionPrompt: 'Massa o‘zgarmas bo‘lib, natijaviy kuch 2 marta ortsa tezlanish qanday o‘zgaradi?',
  predictionOptions: ['2 marta ortadi', '2 marta kamayadi', 'O‘zgarmaydi', '4 marta ortadi'],
  correctPredictionIndex: 0,
  predictionExplanation: 'a = F_nat / m bo‘yicha tezlanish natijaviy kuchga to‘g‘ri proporsional.',
  instructions: ['Slayder orqali F kuchini 40 N ga yetkazing.', 'O‘lchovni jadvalga yozing va xulosani tasdiqlang.'],
  conclusion: 'Tezlanish natijaviy kuchga to‘g‘ri, massaga teskari proporsionaldir.',
  safetyLevel: 'safe_home',
  safetyNote: 'Og‘ir yuklarni baland stol chetida qoldirmang.',
};

describe('PhysicsVirtualLab & PhysicsSceneSvg Component Suite', () => {
  beforeEach(() => {
    hookState.slots = [];
    hookState.index = 0;
  });

  it('renders clean SVG apparatus markup for all 42 physics simulation kinds without error and draws magnetic field lines on magnetic_induction', () => {
    for (const kind of ALL_PHYSICS_SIM_KINDS) {
      const out = evaluatePhysicsSimulation(kind, getDefaultPhysicsParams(kind), 1.2);
      const html = renderToStaticMarkup(<PhysicsSceneSvg output={out} ariaLabel={`Lab ${kind}`} />);
      expect(html).toContain('<svg');
      expect(html).toContain(`aria-label="Lab ${kind}"`);
      expect(html).not.toContain('NaN');
    }

    // Explicitly verify physically closed magnetic field lines (N -> S) on magnetic_induction
    const magOut = evaluatePhysicsSimulation('magnetic_induction', getDefaultPhysicsParams('magnetic_induction'), 0.8);
    const magHtml = renderToStaticMarkup(<PhysicsSceneSvg output={magOut} ariaLabel="Lab magnetic_induction" />);
    expect(magHtml).toContain('data-magnetic-field-lines="true"');
    const magTree = expand(<PhysicsSceneSvg output={magOut} />);
    const fieldGroup = collectElements(magTree, (el) => el.props['data-magnetic-field-lines'] === 'true')[0];
    expect(fieldGroup).toBeDefined();
    const dipoleLoops = collectElements(fieldGroup, (el) => el.type === 'path');
    const fieldArrows = collectElements(fieldGroup, (el) => el.type === 'polygon');
    expect(dipoleLoops.length).toBeGreaterThanOrEqual(4);
    expect(fieldArrows.length).toBeGreaterThanOrEqual(4);

    const diagram: PhysicsVisual = {
      kind: 'mechanics',
      simKind: 'projectile_freefall',
      title: 'Burchak ostida otilgan jism trayektoriyasi',
      caption: 'Gorizontal yo‘nalishda tezlik o‘zgarmas, vertikal yo‘nalishda g tezlanish amal qiladi.',
      altText: 'Parabolik trayektoriya va tezlik vektorlari',
      callouts: [
        { symbol: 'v_0', label: 'Boshlang‘ich tezlik', valueHint: '20 m/s' },
        { symbol: 'H_max', label: 'Eng yuqori nuqta', valueHint: 'v_y = 0' },
      ],
    };
    hookState.slots = [];
    hookState.index = 0;
    const diagramTree = expand(<PhysicsVisualDiagram visual={diagram} />);
    expect(textContent(diagramTree)).toContain('Burchak ostida otilgan jism trayektoriyasi');
  });

  it('enforces Predict -> Experiment -> Record Table -> Confirm Conclusion -> Reset lifecycle', () => {
    const onComplete = vi.fn();
    const onReset = vi.fn();

    const mount = () => {
      hookState.index = 0;
      return expand(<PhysicsVirtualLab lab={sampleLab} lessonId="lesson_phys_02_03" onComplete={onComplete} onReset={onReset} />);
    };

    // Initial render: conclusion button is disabled until prediction + interaction
    let tree = mount();
    const findButton = (label: string) =>
      collectElements(tree, (el) => el.type === 'button' && textContent(el).includes(label))[0];

    expect(findButton('Tajriba xulosasini tasdiqlash')?.props.disabled).toBe(true);

    // 1. Select wrong prediction hypothesis first -> must NOT use low-contrast bg-amber-50 with text-ink
    const wrongPredBtn = collectElements(tree, (el) => el.props['data-prediction-option'] === 1)[0];
    (wrongPredBtn.props.onClick as () => void)();
    tree = mount();
    const wrongBtnRendered = collectElements(tree, (el) => el.props['data-prediction-option'] === 1)[0];
    expect(String(wrongBtnRendered.props.className)).not.toContain('bg-amber-50');
    expect(String(wrongBtnRendered.props.className)).toContain('bg-amber/15');

    // Select correct prediction hypothesis
    const predBtn = collectElements(tree, (el) => el.props['data-prediction-option'] === 0)[0];
    (predBtn.props.onClick as () => void)();
    tree = mount();
    expect(textContent(tree)).toContain('Taxminingiz asosli!');
    // Still disabled until parameter slider or measurement interaction occurs
    expect(findButton('Tajriba xulosasini tasdiqlash')?.props.disabled).toBe(true);

    // 2. Adjust Force slider F -> 50 N (m=5, mu=0.2 => f=10 N => a = (50-10)/5 = 8 m/s²)
    const sliders = collectElements(tree, (el) => el.type === 'input' && el.props.type === 'range');
    expect(sliders.length).toBe(3);
    (sliders[0].props.onChange as (e: { target: { value: string } }) => void)({ target: { value: '50' } });
    tree = mount();
    expect(textContent(tree)).toContain('a = 8');

    // 3. Record measurement row in table
    (findButton('O‘lchovni yozish').props.onClick as () => void)();
    tree = mount();
    expect(textContent(tree)).toContain('Tajriba o‘lchovlari jadvali (1)');

    // 4. Confirm conclusion -> invokes onComplete
    const concludeBtn = findButton('Tajriba xulosasini tasdiqlash');
    expect(concludeBtn.props.disabled).toBe(false);
    (concludeBtn.props.onClick as () => void)();
    expect(onComplete).toHaveBeenCalledTimes(1);
    tree = mount();
    expect(textContent(tree)).toContain('Ilmiy xulosa:');

    // 5. Reset -> clears trials, resets F back to 30 N, disables conclusion button, invokes onReset
    (findButton('Qayta boshlash').props.onClick as () => void)();
    expect(onReset).toHaveBeenCalledTimes(1);
    tree = mount();
    expect(textContent(tree)).not.toContain('Tajriba o‘lchovlari jadvali');
    expect(findButton('Tajriba xulosasini tasdiqlash')?.props.disabled).toBe(true);
  });

  it('keeps vector_addition within [0..400]x[0..220] viewBox and traces forward rays + virtual extensions across all thin_lens_optics regimes', () => {
    for (const params of [
      { a: 20, b: 20, theta: 0 },
      { a: 2, b: 20, theta: 180 },
      { a: 20, b: 20, theta: 90 },
    ]) {
      const out = evaluatePhysicsSimulation('vector_addition', params, 0);
      const tree = expand(<PhysicsSceneSvg output={out} />);
      const lines = collectElements(tree, (el) => el.type === 'line');
      for (const ln of lines) {
        for (const attr of ['x1', 'x2'] as const) {
          const val = Number(ln.props[attr]);
          expect(val).toBeGreaterThanOrEqual(0);
          expect(val).toBeLessThanOrEqual(400);
        }
        for (const attr of ['y1', 'y2'] as const) {
          const val = Number(ln.props[attr]);
          expect(val).toBeGreaterThanOrEqual(0);
          expect(val).toBeLessThanOrEqual(220);
        }
      }
    }

    // Virtual magnifying glass (F = 15, d = 10 -> f = -30) and diverging lens (F = -12, d = 24 -> f = -8)
    // must BOTH render real outgoing transmitted rays past x = 200 AND dashed virtual backward extensions!
    for (const lensParams of [
      { focalCm: 15, objDistCm: 10, objHeightCm: 4 },
      { focalCm: -12, objDistCm: 24, objHeightCm: 4 },
    ]) {
      const lensOut = evaluatePhysicsSimulation('thin_lens_optics', lensParams, 0);
      const lensTree = expand(<PhysicsSceneSvg output={lensOut} />);
      const lines = collectElements(lensTree, (el) => el.type === 'line');
      // Outgoing forward rays extending strictly to the right of the lens (x2 > 220)
      const forwardTransmitted = lines.filter(
        (ln) => Number(ln.props.x2) > 220 && ln.props.stroke !== '#64748b',
      );
      expect(forwardTransmitted.length).toBeGreaterThanOrEqual(2);
      // Dashed virtual ray extension + dashed virtual image
      const dashed = lines.filter((ln) => Boolean(ln.props.strokeDasharray));
      expect(dashed.length).toBeGreaterThanOrEqual(2);
    }

    // At focus (d = F = 15): outgoing rays must have identical slopes (parallel beam to infinity)
    const focusOut = evaluatePhysicsSimulation('thin_lens_optics', { focalCm: 15, objDistCm: 15, objHeightCm: 4 }, 0);
    const focusTree = expand(<PhysicsSceneSvg output={focusOut} />);
    const focusLines = collectElements(focusTree, (el) => el.type === 'line').filter(
      (ln) => Number(ln.props.x2) > 220 && ln.props.stroke !== '#64748b',
    );
    expect(focusLines.length).toBe(2);
    const slope = (ln: React.ReactElement<Record<string, unknown>>) =>
      (Number(ln.props.y2) - Number(ln.props.y1)) / (Number(ln.props.x2) - Number(ln.props.x1));
    expect(slope(focusLines[0])).toBeCloseTo(slope(focusLines[1]), 5);

    // Spherical mirror ray tracing across virtual (convex/plane/d<F), real (d>F), and focal projector (d=F) regimes:
    // Mirror vertex sits at mx = 235; real reflected rays MUST travel back into real space (x2 < 235)!
    for (const mirrorParams of [
      { radiusCm: -24, objDistCm: 24, objHeightCm: 4 }, // Convex mirror (virtual)
      { radiusCm: 0, objDistCm: 24, objHeightCm: 4 }, // Plane mirror (virtual)
      { radiusCm: 24, objDistCm: 8, objHeightCm: 4 }, // Concave mirror d < F (virtual)
    ]) {
      const mOut = evaluatePhysicsSimulation('spherical_mirror_lab', mirrorParams, 0);
      const mTree = expand(<PhysicsSceneSvg output={mOut} />);
      const mLines = collectElements(mTree, (el) => el.type === 'line');
      const reflectedLeft = mLines.filter(
        (ln) => Number(ln.props.x1) === 235 && Number(ln.props.x2) < 220 && !ln.props.strokeDasharray,
      );
      expect(reflectedLeft.length).toBe(2);
      const virtualBehind = mLines.filter(
        (ln) => Number(ln.props.x1) === 235 && Number(ln.props.x2) > 235 && Boolean(ln.props.strokeDasharray),
      );
      expect(virtualBehind.length).toBe(2);
    }

    // Concave mirror at focus (R = 24 -> F = 12, d = 12): reflected rays must travel left (x2 < 220) as a parallel beam!
    const mirrorFocusOut = evaluatePhysicsSimulation(
      'spherical_mirror_lab',
      { radiusCm: 24, objDistCm: 12, objHeightCm: 4 },
      0,
    );
    const mirrorFocusTree = expand(<PhysicsSceneSvg output={mirrorFocusOut} />);
    const mirrorFocusReflected = collectElements(mirrorFocusTree, (el) => el.type === 'line').filter(
      (ln) => Number(ln.props.x1) === 235 && Number(ln.props.x2) < 220,
    );
    expect(mirrorFocusReflected.length).toBe(2);
    expect(slope(mirrorFocusReflected[0])).toBeCloseTo(slope(mirrorFocusReflected[1]), 5);
  });

  it('clamps browser reload readingPosition at the virtual lab step so reload never skips an uncompleted lab', () => {
    const store = new Map<string, string>();
    vi.stubGlobal('sessionStorage', {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, v);
      },
      removeItem: (k: string) => {
        store.delete(k);
      },
    });
    const lesson = PHYSICS_LESSONS.lesson_phys_01_01;
    // Step 7 (index 6) is physicsLab; saving step index 9 (Step 10) must clamp to index 6
    saveLessonPosition('learner_1', lesson, 9);
    expect(readLessonPosition('learner_1', lesson)).toBe(6);
    vi.unstubAllGlobals();
  });
});
