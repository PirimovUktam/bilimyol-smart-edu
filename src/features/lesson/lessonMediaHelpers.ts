import type { MediaLanguage } from '@/domain/entities/LessonMedia';

const CAPTION_LABELS: Record<MediaLanguage, string> = {
  en: 'English',
  tr: 'Türkçe',
  uz: 'Özbekça',
  ru: 'Русский',
};

export function getCaptionLabel(language: MediaLanguage): string {
  return CAPTION_LABELS[language];
}

export function parseTranscriptTurns(transcript: string): Array<{ speaker?: string; text: string }> {
  const lines = transcript
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  return lines.map((line) => {
    const match = line.match(/^([A-Za-zÇĞİÖŞÜçğıöşü0-9'‘’.-]+(?:\s+[A-Za-zÇĞİÖŞÜçğıöşü0-9'‘’.-]+)?):\s+(.+)$/);
    if (match) {
      return { speaker: match[1], text: match[2] };
    }
    return { text: line };
  });
}

export function replayMediaElement(element: HTMLMediaElement | null): void {
  if (!element) return;
  try {
    element.currentTime = 0;
    const maybePromise = element.play?.();
    if (maybePromise && typeof maybePromise.catch === 'function') {
      maybePromise.catch(() => {});
    }
  } catch {
    /* Media playback remains controllable via native element controls. */
  }
}
