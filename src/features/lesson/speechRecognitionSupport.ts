export type OnDeviceSpeechAvailability =
  | 'available'
  | 'downloadable'
  | 'downloading'
  | 'unavailable'
  | 'unknown';

export interface SpeechRecognitionEventLike {
  results: ArrayLike<ArrayLike<{ transcript: string; confidence?: number }>>;
}

export interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  processLocally?: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export interface SpeechRecognitionCtor {
  new (): SpeechRecognitionLike;
  available?: (options: {
    langs: string[];
    processLocally?: boolean;
  }) => Promise<string>;
  install?: (options: {
    langs: string[];
    processLocally?: boolean;
  }) => Promise<boolean>;
}

export interface TurkishSpeechSupport {
  api: boolean;
  onDevice: OnDeviceSpeechAvailability;
}

export const REMOTE_SPEECH_CONSENT_KEY = 'bilimyol_tr_remote_speech_consent';

export function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

function normalizeAvailability(raw: unknown): OnDeviceSpeechAvailability {
  if (
    raw === 'available' ||
    raw === 'downloadable' ||
    raw === 'downloading' ||
    raw === 'unavailable'
  ) {
    return raw;
  }
  return 'unknown';
}

export async function detectTurkishSpeechSupport(): Promise<TurkishSpeechSupport> {
  const Ctor = getSpeechRecognitionCtor();
  if (!Ctor) {
    return { api: false, onDevice: 'unavailable' };
  }
  if (typeof Ctor.available !== 'function') {
    return { api: true, onDevice: 'unknown' };
  }
  try {
    const status = await Ctor.available({ langs: ['tr-TR'], processLocally: true });
    return { api: true, onDevice: normalizeAvailability(status) };
  } catch {
    return { api: true, onDevice: 'unknown' };
  }
}

export async function installTurkishOnDeviceSpeech(): Promise<boolean> {
  const Ctor = getSpeechRecognitionCtor();
  if (!Ctor || typeof Ctor.install !== 'function') return false;
  try {
    const ok = await Ctor.install({ langs: ['tr-TR'], processLocally: true });
    return Boolean(ok);
  } catch {
    return false;
  }
}

export type SpeechStartDecision =
  | 'unsupported'
  | 'local'
  | 'consent_required'
  | 'remote';

export function decideSpeechStart(params: {
  hasApi: boolean;
  onDevice: OnDeviceSpeechAvailability;
  hasConsent: boolean;
}): SpeechStartDecision {
  if (!params.hasApi) return 'unsupported';
  if (params.onDevice === 'available') return 'local';
  if (!params.hasConsent) return 'consent_required';
  return 'remote';
}

function getSessionStorage(): Storage | null {
  if (typeof window !== 'undefined' && window.sessionStorage) {
    return window.sessionStorage;
  }
  if (typeof sessionStorage !== 'undefined') {
    return sessionStorage;
  }
  return null;
}

export function hasRemoteSpeechConsent(): boolean {
  const storage = getSessionStorage();
  if (!storage) return false;
  try {
    return storage.getItem(REMOTE_SPEECH_CONSENT_KEY) === 'granted';
  } catch {
    return false;
  }
}

export function setRemoteSpeechConsent(granted: boolean): void {
  const storage = getSessionStorage();
  if (!storage) return;
  try {
    if (granted) {
      storage.setItem(REMOTE_SPEECH_CONSENT_KEY, 'granted');
    } else {
      storage.removeItem(REMOTE_SPEECH_CONSENT_KEY);
    }
  } catch {
    // Ignore restricted storage environments.
  }
}
