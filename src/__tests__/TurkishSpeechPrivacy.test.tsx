import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  REMOTE_SPEECH_CONSENT_KEY,
  decideSpeechStart,
  detectTurkishSpeechSupport,
  hasRemoteSpeechConsent,
  installTurkishOnDeviceSpeech,
  setRemoteSpeechConsent,
} from '@/features/lesson/speechRecognitionSupport';
import { TurkishSpeakingStudio } from '@/features/lesson/TurkishExperienceWidgets';
import type { TurkishSpeakingActivity } from '@/domain/entities/Lesson';

const sampleActivity: TurkishSpeakingActivity = {
  scenario: 'Kafede sipariş',
  scenarioRu: 'Заказ в кафе',
  targetPhrase: 'Bir fincan Türk kahvesi alabilir miyim?',
  pronunciationGuide: 'bir fin-JAN türk kah-ve-Sİ a-la-bi-LİR mi-yim',
  meaningUz: 'Bir finjon turk qahvasi olsam bo‘ladimi?',
  meaningRu: 'Можно чашку турецкого кофе?',
  roleplayPromptTr: 'Hoş geldiniz! Ne alırsınız?',
  roleplayPromptUz: 'Xush kelibsiz! Nima olasiz?',
  roleplayPromptRu: 'Добро пожаловать! Что будете заказывать?',
  modelReplies: ['Bir fincan Türk kahvesi alabilir miyim?'],
  tipsUz: ['Muloyim so‘rov uchun -abilir miyim shaklini ishlating.'],
  tipsRu: ['Используйте -abilir miyim для вежливой просьбы.'],
};

function createFakeStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear: () => store.clear(),
    getItem: (key: string) => (store.has(key) ? store.get(key)! : null),
    key: (index: number) => Array.from(store.keys())[index] ?? null,
    removeItem: (key: string) => {
      store.delete(key);
    },
    setItem: (key: string, value: string) => {
      store.set(key, String(value));
    },
  };
}

describe('Turkish speech recognition privacy, on-device probing, and consent gating', () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('detects missing SpeechRecognition API honestly', async () => {
    vi.stubGlobal('window', { sessionStorage: createFakeStorage() });
    const support = await detectTurkishSpeechSupport();
    expect(support).toEqual({ api: false, onDevice: 'unavailable' });
  });

  it('probes SpeechRecognition.available with langs:["tr-TR"] and processLocally:true across all states', async () => {
    for (const status of ['available', 'downloadable', 'unavailable'] as const) {
      const available = vi.fn().mockResolvedValue(status);
      class MockSR {
        static available = available;
      }
      vi.stubGlobal('window', {
        SpeechRecognition: MockSR,
        sessionStorage: createFakeStorage(),
      });

      const support = await detectTurkishSpeechSupport();
      expect(available).toHaveBeenCalledWith({ langs: ['tr-TR'], processLocally: true });
      expect(support).toEqual({ api: true, onDevice: status });
    }
  });

  it('returns unknown on-device status when browser exposes webkitSpeechRecognition without static available()', async () => {
    class LegacyWebkitSR {}
    vi.stubGlobal('window', {
      webkitSpeechRecognition: LegacyWebkitSR,
      sessionStorage: createFakeStorage(),
    });

    const support = await detectTurkishSpeechSupport();
    expect(support).toEqual({ api: true, onDevice: 'unknown' });
  });

  it('calls SpeechRecognition.install({ langs: ["tr-TR"], processLocally: true })', async () => {
    const install = vi.fn().mockResolvedValue(true);
    class MockSR {
      static install = install;
    }
    vi.stubGlobal('window', {
      SpeechRecognition: MockSR,
      sessionStorage: createFakeStorage(),
    });

    const ok = await installTurkishOnDeviceSpeech();
    expect(install).toHaveBeenCalledWith({ langs: ['tr-TR'], processLocally: true });
    expect(ok).toBe(true);
  });

  it('persists remote speech consent strictly in sessionStorage under bilimyol_tr_remote_speech_consent', () => {
    const fakeStorage = createFakeStorage();
    vi.stubGlobal('window', { sessionStorage: fakeStorage });

    expect(REMOTE_SPEECH_CONSENT_KEY).toBe('bilimyol_tr_remote_speech_consent');
    expect(hasRemoteSpeechConsent()).toBe(false);

    setRemoteSpeechConsent(true);
    expect(fakeStorage.getItem(REMOTE_SPEECH_CONSENT_KEY)).toBe('granted');
    expect(hasRemoteSpeechConsent()).toBe(true);

    setRemoteSpeechConsent(false);
    expect(fakeStorage.getItem(REMOTE_SPEECH_CONSENT_KEY)).toBeNull();
    expect(hasRemoteSpeechConsent()).toBe(false);
  });

  it('enforces all branches of decideSpeechStart without leaking audio before consent', () => {
    expect(
      decideSpeechStart({ hasApi: false, onDevice: 'unavailable', hasConsent: false }),
    ).toBe('unsupported');
    expect(
      decideSpeechStart({ hasApi: false, onDevice: 'available', hasConsent: true }),
    ).toBe('unsupported');
    expect(
      decideSpeechStart({ hasApi: true, onDevice: 'available', hasConsent: false }),
    ).toBe('local');
    expect(
      decideSpeechStart({ hasApi: true, onDevice: 'downloadable', hasConsent: false }),
    ).toBe('consent_required');
    expect(
      decideSpeechStart({ hasApi: true, onDevice: 'unavailable', hasConsent: false }),
    ).toBe('consent_required');
    expect(
      decideSpeechStart({ hasApi: true, onDevice: 'unknown', hasConsent: false }),
    ).toBe('consent_required');
    expect(
      decideSpeechStart({ hasApi: true, onDevice: 'unavailable', hasConsent: true }),
    ).toBe('remote');
    expect(
      decideSpeechStart({ hasApi: true, onDevice: 'unknown', hasConsent: true }),
    ).toBe('remote');
  });

  it('renders TurkishSpeakingStudio honestly without SpeechRecognition and never claims pronunciation scoring', () => {
    const html = renderToStaticMarkup(
      <TurkishSpeakingStudio activity={sampleActivity} language="uz" />,
    );
    expect(html).toContain('data-testid="speech-unsupported-notice"');
    expect(html).toContain('nutqni aniqlash yo‘q');
    expect(html).toContain('audio yozib olinmaydi');
    expect(html).not.toMatch(/avtomatik talaffuz bahosi/i);
  });
});
