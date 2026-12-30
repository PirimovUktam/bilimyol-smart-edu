import { Fragment, lazy, Suspense } from 'react';

// katex (~300 kB) loads only when a lesson actually renders a formula.
const Formula = lazy(() => import('./FormulaView'));

const markup = /(```[^\n`]*\r?\n[\s\S]*?```|\$\$[\s\S]+?\$\$|\$[^\n$]+\$|`[^\n`]+`)/g;
const boldMarkup = /(\*\*(?:(?!\*\*).)+\*\*)/g;
const headingLine = /^#{1,3}\s+(.+)$/;

function renderBold(line: string) {
  return line.split(boldMarkup).map((segment, idx) =>
    idx % 2 === 1
      ? <strong key={idx}>{segment.slice(2, -2)}</strong>
      : <Fragment key={idx}>{segment}</Fragment>,
  );
}

function renderPlainSpan(text: string, startsAtLineStart: boolean) {
  const lines = text.split(/\r?\n/);
  let prevWasHeading = false;
  return lines.map((line, lineIdx) => {
    const canBeHeading = lineIdx > 0 || startsAtLineStart;
    const match = canBeHeading ? headingLine.exec(line) : null;
    if (match) {
      prevWasHeading = true;
      return <p key={lineIdx} className="font-bold text-ink mt-3">{renderBold(match[1])}</p>;
    }
    const prefix = lineIdx > 0 && !prevWasHeading ? '\n' : '';
    prevWasHeading = false;
    return <Fragment key={lineIdx}>{prefix}{renderBold(line)}</Fragment>;
  });
}

export function LearningText({ text }: { text: string }) {
  const parts = text.split(markup);
  return (
    <div className="min-w-0 break-words whitespace-pre-wrap leading-relaxed">
      {parts.map((part, index) => {
        if (index % 2 === 0) {
          const prev = index > 0 ? parts[index - 1] : '';
          const startsAtLineStart = index === 0 || prev.startsWith('```') || prev.startsWith('$$');
          return <Fragment key={index}>{renderPlainSpan(part, startsAtLineStart)}</Fragment>;
        }
        if (part.startsWith('```')) {
          const end = part.indexOf('\n');
          const language = part.slice(3, end).trim();
          return (
            <div key={index} className="my-3 overflow-hidden rounded-xl bg-navy text-indigo-50">
              {language && <p className="border-b border-white/15 px-3 py-2 text-xs font-semibold">{language}</p>}
              <pre className="overflow-x-auto p-3 text-sm whitespace-pre"><code>{part.slice(end + 1, -3).trimEnd()}</code></pre>
            </div>
          );
        }
        if (part.startsWith('$$')) {
          const source = part.slice(2, -2);
          return (
            <Suspense key={index} fallback={<code className="block max-w-full overflow-x-auto py-2 text-center">{source}</code>}>
              <Formula source={source} display />
            </Suspense>
          );
        }
        if (part.startsWith('$')) {
          const source = part.slice(1, -1);
          return (
            <Suspense key={index} fallback={<code className="inline-block max-w-full align-middle">{source}</code>}>
              <Formula source={source} />
            </Suspense>
          );
        }
        return <code key={index} className="rounded bg-sand px-1.5 py-0.5 text-brand-dark">{part.slice(1, -1)}</code>;
      })}
    </div>
  );
}
