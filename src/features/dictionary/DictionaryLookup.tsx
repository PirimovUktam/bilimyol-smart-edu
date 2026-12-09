import { useTranslation } from '@/core/locales/useTranslation';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Search } from 'lucide-react';
import {
  MAX_RAW_DICTIONARY_INPUT_LENGTH,
  lookupLocalEnglishGlossary,
  normalizeDictionaryPhrase,
  type LocalGlossaryDefinition,
} from '@/app/curriculum/englishGlossary';
import { AppLogger } from '@/core/runtime/appLogger';
import { Button } from '@/presentation/components/Button';

type Definition = LocalGlossaryDefinition;
type Entry = { phonetic?: string; definitions: Definition[]; source: 'local' | 'remote' };

function getEntry(body: unknown): Entry | null {
  if (!Array.isArray(body)) return null;
  const definitions: Definition[] = [];
  let phonetic: string | undefined;
  for (const entry of body.slice(0, 4)) {
    if (!entry || typeof entry !== 'object') continue;
    if (!phonetic) {
      const phonetics: unknown[] = Array.isArray(entry.phonetics) ? entry.phonetics : [];
      const alternate = phonetics.find((item): item is { text: string } =>
        Boolean(item && typeof item === 'object' && 'text' in item && typeof item.text === 'string' && item.text.trim()));
      const hint = typeof entry.phonetic === 'string' && entry.phonetic.trim() ? entry.phonetic : alternate?.text;
      if (hint) phonetic = hint.slice(0, 100);
    }
    if (!Array.isArray(entry.meanings)) continue;
    for (const meaning of entry.meanings.slice(0, 6)) {
      if (!meaning || !Array.isArray(meaning.definitions)) continue;
      const first = meaning.definitions.find((item: unknown) => item && typeof item === 'object' && 'definition' in item && typeof item.definition === 'string' && item.definition.trim());
      if (!first) continue;
      definitions.push({
        partOfSpeech: typeof meaning.partOfSpeech === 'string' ? meaning.partOfSpeech.slice(0, 40) : '',
        definition: first.definition.slice(0, 650),
        example: typeof first.example === 'string' ? first.example.slice(0, 300) : undefined,
      });
      if (definitions.length === 3) return { phonetic, definitions, source: 'remote' };
    }
  }
  return definitions.length ? { phonetic, definitions, source: 'remote' } : null;
}

export function DictionaryLookup() {
  const { t, language } = useTranslation();
  const [word, setWord] = useState('');
  const [result, setResult] = useState<{ word: string; entry: Entry } | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const pending = useRef<AbortController | null>(null);
  useEffect(() => () => { pending.current?.abort(); pending.current = null; }, []);

  const lookup = async (event: FormEvent) => {
    event.preventDefault();
    if (pending.current) return;
    const query = word.length <= MAX_RAW_DICTIONARY_INPUT_LENGTH ? normalizeDictionaryPhrase(word) : '';
    setResult(null);
    setError('');
    if (!query || !/^[a-z]+(?:[\s'-][a-z]+)*$/.test(query) || query.length > 60) {
      setError(t('tutor.lookupWord'));
      return;
    }

    const controller = new AbortController();
    pending.current = controller;
    setLoading(true);
    let timeout: number | undefined;
    try {
      const localMatch = await lookupLocalEnglishGlossary(query, language);
      if (pending.current !== controller) return;
      if (localMatch) {
        setResult({
          word: localMatch.word,
          entry: {
            phonetic: localMatch.phonetic,
            definitions: localMatch.definitions,
            source: 'local',
          },
        });
        return;
      }

      timeout = window.setTimeout(() => controller.abort(), 7500);
      const response = await fetch('https://api.dictionaryapi.dev/api/v2/entries/en/' + encodeURIComponent(query), {
        signal: controller.signal, credentials: 'omit', referrerPolicy: 'no-referrer',
      });
      const entry = response.ok ? getEntry(await response.json()) : null;
      if (pending.current !== controller) return;
      if (entry) setResult({ word: query, entry });
      else if (response.status === 404 || response.ok) setError(t('tutor.wordMissing'));
      else setError(t('tutor.dictionaryUnavailable'));
    } catch (err: unknown) {
      if (pending.current === controller) {
        AppLogger.warn('DictionaryLookup', 'Dictionary lookup failed', err);
        setError(t('tutor.dictionaryNetwork'));
      }
    } finally {
      if (timeout !== undefined) window.clearTimeout(timeout);
      if (pending.current === controller) { pending.current = null; setLoading(false); }
    }
  };

  return <div className="space-y-3">
    <p className="text-sm text-slatefine">{t('tutor.dictionaryDescription')}</p>
    <form onSubmit={(event) => void lookup(event)} className="flex flex-wrap items-end gap-2">
      <label className="min-w-0 flex-1 basis-40 text-sm font-bold">{t('tutor.englishWord')}<input type="text" value={word} maxLength={60} autoComplete="off" spellCheck={false} onChange={(event) => setWord(event.target.value)}
          placeholder="good morning" className="form-input mt-1 px-3" />
      </label>
      <Button type="submit" isLoading={loading} disabled={!word.trim()} leftIcon={<Search aria-hidden="true" className="size-4" />}>{t('tutor.searchWord')}</Button>
    </form>
    {error && <p role="alert" className="rounded-xl border border-[var(--status-rose-border)] bg-[var(--status-rose-bg)] p-3 text-sm font-medium text-[var(--status-rose-fg)]">{error}</p>}
    {result && <section aria-live="polite" className="rounded-card border border-hairline bg-canvas p-4">
      <h3 lang="en" className="font-display text-xl font-bold">{result.word} <span className="text-sm text-slatefine">{result.entry.phonetic}</span></h3>
      <ol lang={result.entry.source === 'local' ? language : 'en'} className="mt-3 space-y-3">{result.entry.definitions.map(({ partOfSpeech, definition, secondaryDefinition, example, exampleTranslation }, index) => <li key={index}>
        {partOfSpeech && <p className="text-xs font-bold text-brand-dark">{partOfSpeech}</p>}
        <p className="break-words text-sm">{definition}</p>
        {secondaryDefinition && (
          <p lang={language === 'ru' ? 'uz' : 'ru'} className="break-words text-xs text-slatefine">{secondaryDefinition}</p>
        )}
        {example && <p lang="en" className="mt-1 break-words text-sm italic text-slatefine">{example}</p>}
        {exampleTranslation && <p className="break-words text-xs text-slatefine">{exampleTranslation}</p>}
      </li>)}</ol>
    </section>}
    <p className="text-xs text-slatefine">{t('tutor.source')}{' '}{result?.entry.source === 'local' ? t('tutor.localGlossarySource') : <a className="font-bold underline" href="https://dictionaryapi.dev/" target="_blank" rel="noreferrer">Free Dictionary API</a>}</p>
  </div>;
}
