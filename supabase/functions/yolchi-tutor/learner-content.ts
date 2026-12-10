/** Pure boundary shared by fresh, cached and deterministic lesson responses. */
const answerFields = new Set([
  'correctIndex', 'correct_index', 'correctOption', 'correct_option',
  'correctOptionId', 'correct_option_id', 'correctAnswer', 'correct_answer',
  'answerIndex', 'answer_index', 'answer', 'explanation',
]);

const SPOILER_FORMULA_LATEX_RE =
  /\\implies|\\Rightarrow|=>|->|→|=\s*\?|\bD\s*=\s*b\^2|x_0\s*=\s*-\\frac\{b\}\{2a\}|\b[fg]\(\s*-?\d+\s*\)\s*=|^\s*0\s*=\s*[-+]?\d*x|a\^2\s*\+\s*b\^2\s*=\s*\(a\s*\+\s*b\)\^2/i;

const CHAINED_FUNC_EQ_RE = /^(\s*[fg]\(x\)\s*=\s*[^=]+?)\s*=\s*[-+]?\d+(?:\.\d+)?\s*$/i;

/**
 * Post-parse anti-spoiler sanitizer for learner-visible question `formulaLatex`.
 * Keeps clean problem stems (`f(x) = 2x + 3`, `\frac{x^2 - 9}{x - 3}`) while
 * stripping worked substitutions, implication arrows, and formula giveaways.
 */
export function sanitizeQuestionFormulaLatex(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return null;

  const chained = CHAINED_FUNC_EQ_RE.exec(trimmed);
  if (chained) {
    const stemOnly = chained[1].trim();
    return SPOILER_FORMULA_LATEX_RE.test(stemOnly) ? null : stemOnly;
  }

  if (SPOILER_FORMULA_LATEX_RE.test(trimmed)) {
    return null;
  }

  return trimmed;
}

export function stripAnswerKeys(value: unknown): any {
  if (Array.isArray(value)) return value.map(stripAnswerKeys);
  if (value === null || typeof value !== 'object') return value;
  return Object.fromEntries(
    Object.entries(value)
      .filter(([key]) => !answerFields.has(key))
      .map(([key, nested]) => {
        if (key === 'formulaLatex' || key === 'formula_latex') {
          return [key, sanitizeQuestionFormulaLatex(nested)];
        }
        return [key, stripAnswerKeys(nested)];
      }),
  );
}

/** Template ids are not global question ids: each skill owns its answer row. */
export function scopeFallbackQuestionId(sourceId: string, courseId: string, skillId: string): string {
  return `${sourceId}_${courseId}_${skillId}`;
}

export type MediaLanguage = 'en' | 'uz' | 'ru';

const LESSON_ASSET_RE = /^\/lesson-media\/(?:[a-z0-9_-]+\/)*[a-z0-9_-]+\.[a-z0-9]+$/;
const AUDIO_EXT_RE = /\.(mp3|m4a|ogg|wav)$/;
const VIDEO_EXT_RE = /\.(mp4|webm)$/;
const IMAGE_EXT_RE = /\.(png|jpg|jpeg|webp|svg)$/;

export function isSafeLessonAudioSource(value: unknown): value is string {
  return typeof value === 'string' && LESSON_ASSET_RE.test(value) && AUDIO_EXT_RE.test(value);
}

export function isSafeLessonImageSource(value: unknown): value is string {
  return typeof value === 'string' && LESSON_ASSET_RE.test(value) && IMAGE_EXT_RE.test(value);
}

function isApprovedLanguage(value: unknown): value is MediaLanguage {
  return value === 'en' || value === 'uz' || value === 'ru';
}

function isValidVtt(value: unknown): value is string {
  return typeof value === 'string' && LESSON_ASSET_RE.test(value) && value.endsWith('.vtt');
}

export function readApprovedLessonMedia(raw: unknown): Record<string, unknown> | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const media = raw as Record<string, unknown>;
  if (
    media.reviewStatus !== 'approved' ||
    typeof media.title !== 'string' ||
    !media.title.trim() ||
    !isApprovedLanguage(media.language) ||
    typeof media.source !== 'string' ||
    !LESSON_ASSET_RE.test(media.source)
  ) {
    return undefined;
  }

  const id = typeof media.id === 'string' && media.id.trim() ? media.id.trim() : undefined;
  const titleUz = typeof media.titleUz === 'string' && media.titleUz.trim() ? media.titleUz.trim() : undefined;
  const titleRu = typeof media.titleRu === 'string' && media.titleRu.trim() ? media.titleRu.trim() : undefined;
  const provenance = typeof media.provenance === 'string' && media.provenance.trim() ? media.provenance.trim() : undefined;
  const attribution = typeof media.attribution === 'string' && media.attribution.trim() ? media.attribution.trim() : undefined;
  const base: Record<string, unknown> = {
    ...(id ? { id } : {}),
    title: media.title.trim(),
    ...(titleUz ? { titleUz } : {}),
    ...(titleRu ? { titleRu } : {}),
    source: media.source,
    language: media.language,
    reviewStatus: 'approved',
    ...(provenance ? { provenance } : {}),
    ...(attribution ? { attribution } : {}),
  };

  if (media.kind === 'image') {
    if (!IMAGE_EXT_RE.test(media.source) || typeof media.alt !== 'string' || !media.alt.trim()) {
      return undefined;
    }
    let transcript: string | undefined;
    if (media.transcript !== undefined) {
      if (typeof media.transcript !== 'string' || media.transcript.length > 16000) return undefined;
      if (media.transcript.trim()) transcript = media.transcript.trim();
    }
    const durationSeconds =
      typeof media.durationSeconds === 'number' &&
      Number.isFinite(media.durationSeconds) &&
      media.durationSeconds > 0
        ? media.durationSeconds
        : undefined;
    const altUz = typeof media.altUz === 'string' && media.altUz.trim() ? media.altUz.trim() : undefined;
    const altRu = typeof media.altRu === 'string' && media.altRu.trim() ? media.altRu.trim() : undefined;

    return {
      ...base,
      kind: 'image',
      alt: media.alt.trim(),
      ...(altUz ? { altUz } : {}),
      ...(altRu ? { altRu } : {}),
      ...(transcript ? { transcript } : {}),
      ...(durationSeconds !== undefined ? { durationSeconds } : {}),
    };
  }

  if (
    typeof media.transcript !== 'string' ||
    !media.transcript.trim() ||
    media.transcript.length > 16000 ||
    typeof media.durationSeconds !== 'number' ||
    !Number.isFinite(media.durationSeconds) ||
    media.durationSeconds <= 0
  ) {
    return undefined;
  }

  let posterImage: string | undefined;
  if (media.posterImage !== undefined) {
    if (
      typeof media.posterImage !== 'string' ||
      !LESSON_ASSET_RE.test(media.posterImage) ||
      !IMAGE_EXT_RE.test(media.posterImage)
    ) {
      return undefined;
    }
    posterImage = media.posterImage;
  }

  const posterAlt =
    posterImage && typeof media.posterAlt === 'string' && media.posterAlt.trim()
      ? media.posterAlt.trim()
      : undefined;
  const posterAltUz =
    posterImage && typeof media.posterAltUz === 'string' && media.posterAltUz.trim()
      ? media.posterAltUz.trim()
      : undefined;
  const posterAltRu =
    posterImage && typeof media.posterAltRu === 'string' && media.posterAltRu.trim()
      ? media.posterAltRu.trim()
      : undefined;

  const timedDetails: Record<string, unknown> = {
    ...base,
    transcript: media.transcript,
    durationSeconds: media.durationSeconds,
    ...(posterImage ? { posterImage } : {}),
    ...(posterAlt ? { posterAlt } : {}),
    ...(posterAltUz ? { posterAltUz } : {}),
    ...(posterAltRu ? { posterAltRu } : {}),
  };

  if (media.kind === 'audio' && AUDIO_EXT_RE.test(media.source)) {
    if (media.captions !== undefined && !isValidVtt(media.captions)) return undefined;
    const captions = typeof media.captions === 'string' ? media.captions : undefined;
    return {
      ...timedDetails,
      kind: 'audio',
      ...(captions ? { captions } : {}),
    };
  }

  if (media.kind === 'video' && VIDEO_EXT_RE.test(media.source) && isValidVtt(media.captions)) {
    return {
      ...timedDetails,
      kind: 'video',
      captions: media.captions,
    };
  }

  return undefined;
}

const UNSAFE_DIRECT_MEDIA_KEYS = new Set([
  'mediaUrl', 'media_url', 'imageUrl', 'image_url', 'audioUrl', 'audio_url', 'videoUrl', 'video_url',
]);

const STEP_ROOT_DIRECT_MEDIA_KEYS = new Set([
  ...UNSAFE_DIRECT_MEDIA_KEYS,
  'posterImage', 'poster_image', 'audioSrc', 'audio_src', 'imageSrc', 'image_src', 'videoSrc', 'video_src',
]);

export function sanitizeFlashcards(raw: unknown): Record<string, unknown>[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  return raw
    .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === 'object' && !Array.isArray(item))
    .map((card) => {
      const next: Record<string, unknown> = { ...card };
      for (const bad of UNSAFE_DIRECT_MEDIA_KEYS) delete next[bad];
      if ('media' in next) {
        const approved = readApprovedLessonMedia(next.media);
        if (approved) next.media = approved;
        else delete next.media;
      }
      if (!isSafeLessonAudioSource(next.audioSrc)) delete next.audioSrc;
      if (!isSafeLessonAudioSource(next.audio_src)) delete next.audio_src;
      if (!isSafeLessonImageSource(next.imageSrc)) delete next.imageSrc;
      if (!isSafeLessonImageSource(next.image_src)) delete next.image_src;
      return next;
    });
}

export function sanitizeStepMedia(step: unknown): Record<string, unknown> {
  if (!step || typeof step !== 'object' || Array.isArray(step)) return {};
  const next: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(step as Record<string, unknown>)) {
    if (STEP_ROOT_DIRECT_MEDIA_KEYS.has(k)) continue;
    if (k === 'media') {
      const approved = readApprovedLessonMedia(v);
      if (approved) next.media = approved;
      continue;
    }
    if (k === 'flashcards') {
      const safeCards = sanitizeFlashcards(v);
      if (safeCards) next.flashcards = safeCards;
      continue;
    }
    if (k === 'interactiveQuestion' || k === 'interactive_question') {
      if (v && typeof v === 'object' && !Array.isArray(v)) {
        const qCopy: Record<string, unknown> = { ...(v as Record<string, unknown>) };
        for (const bad of UNSAFE_DIRECT_MEDIA_KEYS) delete qCopy[bad];
        if ('media' in qCopy) {
          const approvedQMedia = readApprovedLessonMedia(qCopy.media);
          if (approvedQMedia) qCopy.media = approvedQMedia;
          else delete qCopy.media;
        }
        next[k] = qCopy;
      }
      continue;
    }
    next[k] = v;
  }
  return next;
}

export function sanitizeQuestionMedia<T extends Record<string, unknown>>(question: T): T {
  const next: Record<string, unknown> = { ...question };
  for (const bad of UNSAFE_DIRECT_MEDIA_KEYS) delete next[bad];
  if ('media' in next) {
    const approved = readApprovedLessonMedia(next.media);
    if (approved) next.media = approved;
    else delete next.media;
  }
  return next as T;
}
