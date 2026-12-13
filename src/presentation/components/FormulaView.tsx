import katex from 'katex';

export function Formula({ source, display = false }: { source: string; display?: boolean }) {
  const className = display ? 'block max-w-full overflow-x-auto py-2 text-center' : 'inline-block max-w-full align-middle';
  if (source.length > 2000) return <code className={className}>{source}</code>;
  try {
    const html = katex.renderToString(source, {
      output: 'mathml',
      displayMode: display,
      trust: false,
      strict: 'ignore',
      maxExpand: 150,
      maxSize: 16,
    });
    return <span className={className} dangerouslySetInnerHTML={{ __html: html }} />;
  } catch {
    return <code className={className}>{source}</code>;
  }
}

export default Formula;
