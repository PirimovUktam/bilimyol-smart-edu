import { Fragment, memo, useEffect, useState } from 'react';
import type KatexNamespace from 'katex';
import { CodeBlock } from './CodeBlock';
import { isCodeLikeContent } from './codeDetection';

let katexInstance: typeof KatexNamespace | null = null;
let katexLoadPromise: Promise<typeof KatexNamespace> | null = null;
const formulaHtmlCache = new Map<string, string>();
const MAX_FORMULA_CACHE_ENTRIES = 512;

async function ensureKatexLoaded(): Promise<typeof KatexNamespace> {
  if (katexInstance) return katexInstance;
  if (!katexLoadPromise) {
    katexLoadPromise = import('katex').then((mod) => {
      katexInstance = (mod.default ?? mod) as typeof KatexNamespace;
      return katexInstance;
    });
  }
  return katexLoadPromise;
}

if (!import.meta.env.PROD && import.meta.env.VITEST) {
  await ensureKatexLoaded();
}

function renderFormulaCached(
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

export const Formula = memo(function Formula({
  source,
  display = false,
}: {
  source: string;
  display?: boolean;
}) {
  const [, setKatexReady] = useState(() => katexInstance !== null);
  const needsKatex =
    typeof source === 'string' &&
    source.length > 0 &&
    source.length <= 2000 &&
    !isCodeLikeContent(source);

  useEffect(() => {
    if (!needsKatex || katexInstance !== null) return;
    let cancelled = false;
    void ensureKatexLoaded().then(() => {
      if (!cancelled) setKatexReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, [needsKatex]);

  if (typeof source !== 'string' || !source) return null;
  const className = display
    ? 'block max-w-full overflow-x-auto py-2 text-center'
    : 'inline-block max-w-full align-middle';

  // Strict separation: HTML, CSS, or programming code must NEVER enter KaTeX math mode.
  if (isCodeLikeContent(source)) {
    if (display) {
      return <CodeBlock code={source} className="text-left" />;
    }
    return (
      <code className="rounded bg-sand px-1.5 py-0.5 font-mono text-sm text-brand-dark whitespace-pre-wrap">
        {source}
      </code>
    );
  }

  if (source.length > 2000) return <code className={className}>{source}</code>;
  if (!katexInstance) {
    return <code className={className}>{source}</code>;
  }

  try {
    const html = renderFormulaCached(katexInstance, source, display);
    return <span className={className} dangerouslySetInnerHTML={{ __html: html }} />;
  } catch {
    return <code className={className}>{source}</code>;
  }
});

// Match fenced blocks and inline backticks BEFORE $math$ so backticked code
// containing '$' is never misinterpreted as KaTeX math.
const markup =
  /(```[^\n`]*\r?\n[\s\S]*?(?:```|$)|`[^\n`]+`|\$\$[\s\S]+?\$\$|\$[^\n$]+\$)/g;

export const LearningText = memo(function LearningText({
  text,
  inline = false,
  className = '',
}: {
  text: string;
  inline?: boolean;
  className?: string;
}) {
  if (typeof text !== 'string' || !text) return null;

  const parts = text.split(markup);
  const isBlockToken = (idx: number) =>
    idx >= 0 &&
    idx < parts.length &&
    idx % 2 === 1 &&
    (parts[idx].startsWith('```') || parts[idx].startsWith('$$'));
  const hasBlockToken = parts.some((_, index) => isBlockToken(index));

  const rendered = parts.map((part, index) => {
    if (index % 2 === 0) {
      let prose = part;
      if (isBlockToken(index - 1)) {
        prose = prose.replace(/^(?:\r?\n)+/, '');
      }
      if (isBlockToken(index + 1)) {
        prose = prose.replace(/(?:\r?\n)+$/, '');
      }
      if (!prose) return null;
      return <Fragment key={index}>{prose}</Fragment>;
    }
    if (part.startsWith('```')) {
      const end = part.indexOf('\n');
      const language = end >= 0 ? part.slice(3, end).replace(/\r$/, '').trim() : '';
      const rawBody = end >= 0 ? part.slice(end + 1) : part.slice(3);
      const code = rawBody.endsWith('```') ? rawBody.slice(0, -3) : rawBody;
      return <CodeBlock key={index} code={code} language={language} />;
    }
    if (part.startsWith('`')) {
      return (
        <code
          key={index}
          className="rounded-md border border-hairline bg-sand px-1.5 py-0.5 font-mono text-[0.9em] text-brand-dark whitespace-pre-wrap"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    const display = part.startsWith('$$') && !inline;
    const rawMath = part.startsWith('$$') ? part.slice(2, -2).trim() : part.slice(1, -1);
    return <Formula key={index} source={rawMath} display={display} />;
  });

  if (inline) {
    return <span className={className || undefined}>{rendered}</span>;
  }
  if (hasBlockToken) {
    return <div className={['whitespace-pre-line', className].filter(Boolean).join(' ')}>{rendered}</div>;
  }
  return <span className={['whitespace-pre-line', className].filter(Boolean).join(' ')}>{rendered}</span>;
});
