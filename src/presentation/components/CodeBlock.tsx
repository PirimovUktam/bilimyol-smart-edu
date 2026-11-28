import { useEffect, useRef, useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { useTranslation } from '@/core/locales/useTranslation';

const LANGUAGE_LABELS: Record<string, string> = {
  html: 'HTML',
  css: 'CSS',
  py: 'Python',
  python: 'Python',
  js: 'JavaScript',
  javascript: 'JavaScript',
  ts: 'TypeScript',
  typescript: 'TypeScript',
  sql: 'SQL',
  json: 'JSON',
  bash: 'Shell',
  sh: 'Shell',
};

function formatLanguageLabel(language?: string): string {
  const key = (language ?? '').trim().toLowerCase();
  if (!key) return 'Code';
  return LANGUAGE_LABELS[key] ?? key;
}

export function CodeBlock({
  code,
  language,
  className = '',
}: {
  code: string;
  language?: string;
  className?: string;
}) {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        clearTimeout(timerRef.current);
      }
    };
  }, []);

  const normalizedCode = code.replace(/\r\n/g, '\n').replace(/\n[ \t]*$/, '');
  const normalizedLang = (language ?? '').trim().toLowerCase() || 'text';
  const label = formatLanguageLabel(language);

  const handleCopy = () => {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      void navigator.clipboard
        .writeText(normalizedCode)
        .then(() => {
          setCopied(true);
          if (timerRef.current !== null) clearTimeout(timerRef.current);
          timerRef.current = setTimeout(() => setCopied(false), 1800);
        })
        .catch(() => {
          // Ignore clipboard denial in restricted browser contexts.
        });
    }
  };

  return (
    <div
      data-code-block="true"
      data-language={normalizedLang}
      className={`my-3 overflow-hidden rounded-2xl border border-hairline bg-navy text-slate-50 shadow-[var(--surface-shadow)] ${className}`.trim()}
    >
      <div className="flex items-center justify-between gap-2 border-b border-white/15 px-3.5 py-2">
        <span className="font-mono text-xs font-semibold text-slate-200">{label}</span>
        <button
          type="button"
          onClick={handleCopy}
          aria-label={copied ? t('lesson.copiedCode') : t('lesson.copyCode')}
          className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 text-xs font-medium text-slate-100 transition-colors hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white cursor-pointer"
        >
          {copied ? <Check aria-hidden="true" className="size-3.5 text-mint" /> : <Copy aria-hidden="true" className="size-3.5" />}
          <span>{copied ? t('lesson.copiedCode') : t('lesson.copyCode')}</span>
        </button>
      </div>
      <pre
        tabIndex={0}
        className="overflow-x-auto p-4 font-mono text-sm leading-relaxed text-slate-50 whitespace-pre focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-white"
      >
        <code data-code-language={normalizedLang} className="font-mono">
          {normalizedCode}
        </code>
      </pre>
    </div>
  );
}
