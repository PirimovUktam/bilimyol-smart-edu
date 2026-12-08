// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ru } from '../core/locales/messages.ru';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.doUnmock('../core/locales/messages.ru');
  vi.resetModules();
});

describe('non-blocking Russian preference bootstrap re-renders useTranslation subscribers', () => {
  it('re-renders from Uzbek fallback to Russian when loadRussian finishes after initial ru boot', async () => {
    vi.resetModules();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => (key === 'bilimyol.language' ? 'ru' : null),
      setItem: vi.fn(),
    });

    let resolveRu!: (mod: { ru: typeof ru }) => void;
    const pendingRu = new Promise<{ ru: typeof ru }>((resolve) => {
      resolveRu = resolve;
    });
    vi.doMock('../core/locales/messages.ru', () => pendingRu);

    const { usePreferences } = await import('../core/preferences/preferences');
    const { useTranslation } = await import('../core/locales/useTranslation');

    expect(usePreferences.getState().language).toBe('ru');

    function Greeting() {
      const { language, t } = useTranslation();
      return (
        <div>
          <span data-testid="lang">{language}</span>
          <span data-testid="label">{t('auth.login')}</span>
        </div>
      );
    }

    const loadPromise = usePreferences.getState().setLanguage('ru', false);
    render(<Greeting />);

    expect(screen.getByTestId('lang').textContent).toBe('ru');
    expect(screen.getByTestId('label').textContent).toBe('Kirish');

    await act(async () => {
      resolveRu({ ru });
      await loadPromise;
    });

    expect(screen.getByTestId('lang').textContent).toBe('ru');
    expect(screen.getByTestId('label').textContent).toBe('Войти');
  });

  it('ignores stale pending Russian load after rapid switch to uz, then renders Russian on switch back', async () => {
    vi.resetModules();
    const storage = new Map<string, string>([['bilimyol.language', 'ru']]);
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => {
        storage.set(key, value);
      },
    });

    let resolveRu!: (mod: { ru: typeof ru }) => void;
    const pendingRu = new Promise<{ ru: typeof ru }>((resolve) => {
      resolveRu = resolve;
    });
    vi.doMock('../core/locales/messages.ru', () => pendingRu);

    const { usePreferences } = await import('../core/preferences/preferences');
    const { useTranslation } = await import('../core/locales/useTranslation');

    function Label() {
      const { language, t } = useTranslation();
      return <span data-testid="out">{`${language}:${t('auth.login')}`}</span>;
    }

    const initialLoad = usePreferences.getState().setLanguage('ru', false);
    render(<Label />);
    expect(screen.getByTestId('out').textContent).toBe('ru:Kirish');

    await act(async () => {
      await usePreferences.getState().setLanguage('uz', true);
    });
    expect(screen.getByTestId('out').textContent).toBe('uz:Kirish');

    await act(async () => {
      resolveRu({ ru });
      await initialLoad;
    });
    expect(screen.getByTestId('out').textContent).toBe('uz:Kirish');

    await act(async () => {
      await usePreferences.getState().setLanguage('ru', true);
    });
    expect(screen.getByTestId('out').textContent).toBe('ru:Войти');
  });
});
