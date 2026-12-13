import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// WCAG 2.1 contrast audit of the semantic theme tokens.
const css = readFileSync('src/theme.css', 'utf8');
const [lightBlock, darkBlock = ''] = css.split(':root[data-theme="dark"]');

function tokens(block: string) {
  const found: Record<string, string> = {};
  for (const match of block.matchAll(/--(?:color-)?([a-z-]+):\s*(#[0-9a-f]{6})/g)) found[match[1]] = match[2];
  return found;
}

function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const channel = parseInt(hex.slice(i, i + 2), 16) / 255;
    return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string) {
  const [lighter, darker] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (lighter + 0.05) / (darker + 0.05);
}

const themes = [
  { name: 'light', tokens: tokens(lightBlock) },
  { name: 'dark', tokens: tokens(darkBlock) },
];

const text = ['ink', 'graphite', 'slatefine', 'brand', 'brand-dark', 'path'] as const;
const surfaces = ['paper', 'canvas', 'sand'] as const;

describe('theme contrast', () => {
  for (const { name, tokens: t } of themes) {
    describe(name, () => {
      for (const ink of text) {
        for (const surface of surfaces) {
          it(`${ink} on ${surface} >= 4.5`, () => {
            expect(contrast(t[ink], t[surface])).toBeGreaterThanOrEqual(4.5);
          });
        }
      }
      // faint is the input placeholder color; placeholders render on paper inputs only.
      it('faint on paper >= 4.5', () => {
        expect(contrast(t.faint, t.paper)).toBeGreaterThanOrEqual(4.5);
      });
      // control-border outlines form controls: WCAG 1.4.11 needs 3:1 for UI boundaries.
      it('control-border on paper >= 3', () => {
        expect(contrast(t['control-border'], t.paper)).toBeGreaterThanOrEqual(3);
      });
    });
  }
});
