import { Fragment, memo, useEffect, useState } from 'react';
import { CodeBlock } from './CodeBlock';
import { isCodeLikeContent } from './codeDetection';
import { ensureKatexLoaded, getLoadedKatex, renderFormulaCached } from './katexRuntime';

export const Formula = memo(function Formula({
  source,
  display = false,
}: {
  source: string;
  display?: boolean;
}) {
  const [katexReady, setKatexReady] = useState(() => getLoadedKatex() !== null);
  const needsKatex =
    typeof source === 'string' &&
    source.length > 0 &&
    source.length <= 2000 &&
    !isCodeLikeContent(source);

  useEffect(() => {
    if (!needsKatex || katexReady) return;
    if (getLoadedKatex() !== null) {
      setKatexReady(true);
      return;
    }
    let cancelled = false;
    void ensureKatexLoaded()
      .then(() => {
        if (!cancelled) setKatexReady(true);
      })
      .catch(() => {
        /* Fallback <code> remains rendered on chunk failure; next mount retries cleanly. */
      });
    return () => {
      cancelled = true;
    };
  }, [needsKatex, katexReady]);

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
  const loadedKatex = getLoadedKatex();
  if (!loadedKatex) {
    return <code className={className}>{source}</code>;
  }

  try {
    const html = renderFormulaCached(loadedKatex, source, display);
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

  if (inline && !hasBlockToken) {
    return (
      <span className={`min-w-0 break-words whitespace-pre-wrap ${className}`.trim()}>
        {rendered}
      </span>
    );
  }

  return (
    <div className={`min-w-0 break-words whitespace-pre-wrap leading-relaxed ${className}`.trim()}>
      {rendered}
    </div>
  );
});
