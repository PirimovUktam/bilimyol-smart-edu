import type KatexNamespace from 'katex';

export type KatexImporter = () => Promise<{ default?: typeof KatexNamespace } | typeof KatexNamespace>;
const defaultKatexImporter: KatexImporter = () => import('katex');

let katexImporter: KatexImporter = defaultKatexImporter;
let katexInstance: typeof KatexNamespace | null = null;
let katexLoadPromise: Promise<typeof KatexNamespace> | null = null;
const formulaHtmlCache = new Map<string, string>();
const MAX_FORMULA_CACHE_ENTRIES = 512;

export function getLoadedKatex(): typeof KatexNamespace | null {
  return katexInstance;
}

export function configureKatexLoaderForTests(importer?: KatexImporter | null): void {
  katexImporter = importer ?? defaultKatexImporter;
  katexInstance = null;
  katexLoadPromise = null;
  formulaHtmlCache.clear();
}

export async function ensureKatexLoaded(): Promise<typeof KatexNamespace> {
  if (katexInstance) return katexInstance;
  if (!katexLoadPromise) {
    katexLoadPromise = katexImporter()
      .then((mod) => {
        const resolved = (
          mod && typeof mod === 'object' && 'default' in mod && mod.default ? mod.default : mod
        ) as typeof KatexNamespace;
        katexInstance = resolved;
        return resolved;
      })
      .catch((err) => {
        katexLoadPromise = null;
        throw err;
      });
  }
  return katexLoadPromise;
}

export function renderFormulaCached(
  katexLib: typeof KatexNamespace,
  source: string,
  display: boolean,
): string {
  const cacheKey = `${display ? 'D' : 'I'}:${source}`;
  const existing = formulaHtmlCache.get(cacheKey);
  if (existing !== undefined) return existing;

  const html = katexLib.renderToString(source, {
    output: 'mathml',
    displayMode: display,
    trust: false,
    strict: 'ignore',
    maxExpand: 150,
    maxSize: 16,
  });

  if (formulaHtmlCache.size >= MAX_FORMULA_CACHE_ENTRIES) {
    const oldestKey = formulaHtmlCache.keys().next().value;
    if (oldestKey !== undefined) {
      formulaHtmlCache.delete(oldestKey);
    }
  }
  formulaHtmlCache.set(cacheKey, html);
  return html;
}

if (!import.meta.env.PROD && import.meta.env.VITEST) {
  await ensureKatexLoaded();
}
