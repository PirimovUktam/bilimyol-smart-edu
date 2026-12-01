import { useCallback, useEffect, useLayoutEffect, useState } from 'react';
import { Moon, Sun } from 'lucide-react';
import { useTranslation } from '@/core/locales/useTranslation';
import { preferenceKeys, syncPreferenceDocument, usePreferences } from '@/core/preferences/preferences';

export function PreferencesDocumentSync() {
  const { theme, language, setLanguage } = usePreferences();

  useLayoutEffect(() => {
    syncPreferenceDocument(theme, language);
  }, [theme, language]);

  useEffect(() => {
    const sync = (event: StorageEvent) => {
      if (event.key === preferenceKeys.theme && (event.newValue === 'light' || event.newValue === 'dark')) {
        usePreferences.setState({ theme: event.newValue });
      }
      if (event.key === preferenceKeys.language && (event.newValue === 'uz' || event.newValue === 'ru')) {
        void setLanguage(event.newValue, false).catch(() => undefined);
      }
    };
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, [setLanguage]);

  return null;
}

interface PreferenceControlsProps {
  compact?: boolean;
  className?: string;
}

export function PreferenceControls({ compact = false, className = '' }: PreferenceControlsProps) {
  const { theme, language, setTheme, setLanguage } = usePreferences();
  const { t } = useTranslation();
  const [changingLanguage, setChangingLanguage] = useState(false);
  const [languageFailed, setLanguageFailed] = useState(false);

  const changeLanguage = useCallback(async (next: 'uz' | 'ru', persist = true) => {
    setChangingLanguage(true);
    setLanguageFailed(false);
    try {
      await setLanguage(next, persist);
    } catch {
      setLanguageFailed(true);
    } finally {
      setChangingLanguage(false);
    }
  }, [setLanguage]);

  const Icon = theme === 'dark' ? Sun : Moon;
  const controlClass = compact
    ? 'preference-control preference-control-compact'
    : 'preference-control';

  return (
    <div className={`flex items-center gap-1.5 ${className}`}>
      <button
        type="button"
        className={controlClass}
        aria-label={t(theme === 'dark' ? 'common.light' : 'common.dark')}
        title={t(theme === 'dark' ? 'common.light' : 'common.dark')}
        onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
      >
        <Icon className="size-4" aria-hidden="true" />
      </button>
      <label className="sr-only" htmlFor="interface-language">{t('common.language')}</label>
      <select
        id="interface-language"
        aria-label={t('common.language')}
        className={compact ? `${controlClass} min-w-12` : `${controlClass} flex-1`}
        value={language}
        disabled={changingLanguage}
        onChange={(event) => void changeLanguage(event.target.value === 'ru' ? 'ru' : 'uz')}
      >
        <option value="uz">{compact ? 'UZ' : 'UZ · O‘zbekcha'}</option>
        <option value="ru">{compact ? 'RU' : 'RU · Русский'}</option>
      </select>
      {languageFailed && (
        <span role="alert" title={t('admin.loadFailed')} className="max-w-36 text-xs text-coral">
          {t('admin.loadFailed')}
        </span>
      )}
    </div>
  );
}

export function PreferencesBar() {
  const { t } = useTranslation();
  return (
    <header className="preferences-bar" aria-label={t('common.settings')}>
      <PreferenceControls />
    </header>
  );
}
