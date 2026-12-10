import type { FlashcardSrsBucket, FlashcardSrsEntry } from '@/domain/entities/LearnerProfile';

export const SRS_INTERVALS_DAYS = [0, 1, 3, 7, 14] as const;

export function computeNextFlashcardSrs(
  existing: FlashcardSrsEntry | undefined,
  cardId: string,
  rating: 'need_practice' | 'remembered',
  now: Date = new Date(),
  intervalsDays: readonly number[] = SRS_INTERVALS_DAYS,
): FlashcardSrsEntry {
  const reviewCount = (existing?.reviewCount ?? 0) + 1;
  const nowIso = now.toISOString();

  if (rating === 'need_practice') {
    return {
      cardId,
      status: 'need_practice',
      bucket: 'need_practice',
      reviewCount,
      intervalDays: 0,
      lastReviewedAt: nowIso,
      nextReviewAt: nowIso,
    };
  }

  const normalizedIntervals = intervalsDays.length >= 2 ? intervalsDays : SRS_INTERVALS_DAYS;
  const currentIdx = existing?.status === 'remembered'
    ? normalizedIntervals.findIndex((days) => days >= existing.intervalDays)
    : 0;
  const nextIdx =
    existing?.status !== 'remembered' || existing.intervalDays < 1
      ? 1
      : Math.min(normalizedIntervals.length - 1, Math.max(1, currentIdx) + 1);

  const intervalDays = Math.max(1, normalizedIntervals[nextIdx] ?? 1);
  const bucket: FlashcardSrsBucket =
    intervalDays >= 7 ? 'mastered' : intervalDays >= 3 ? 'review' : 'learning';
  const nextReviewAt = new Date(now.getTime() + intervalDays * 86_400_000).toISOString();

  return {
    cardId,
    status: 'remembered',
    bucket,
    reviewCount,
    intervalDays,
    lastReviewedAt: nowIso,
    nextReviewAt,
  };
}

export function isFlashcardDue(entry: FlashcardSrsEntry | undefined, now: Date = new Date()): boolean {
  if (!entry) return true;
  if (entry.status === 'need_practice') return true;
  const dueMs = Date.parse(entry.nextReviewAt);
  if (!Number.isFinite(dueMs)) return true;
  return dueMs <= now.getTime();
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

export function sanitizeFlashcardSrsByCourse(
  raw: unknown,
): Record<string, Record<string, FlashcardSrsEntry>> {
  if (!isRecord(raw)) return {};
  const sanitized: Record<string, Record<string, FlashcardSrsEntry>> = {};
  for (const [courseId, rawDeck] of Object.entries(raw)) {
    if (!isRecord(rawDeck)) continue;
    const deck: Record<string, FlashcardSrsEntry> = {};
    for (const [cardKey, rawCard] of Object.entries(rawDeck)) {
      if (!isRecord(rawCard)) continue;
      const cardId =
        typeof rawCard.cardId === 'string' && rawCard.cardId.trim() ? rawCard.cardId.trim() : cardKey;
      const status: FlashcardSrsEntry['status'] =
        rawCard.status === 'remembered' ? 'remembered' : 'need_practice';
      const intervalDays =
        typeof rawCard.intervalDays === 'number' && Number.isFinite(rawCard.intervalDays)
          ? Math.max(0, Math.trunc(rawCard.intervalDays))
          : status === 'remembered'
            ? 1
            : 0;
      const bucket: FlashcardSrsBucket =
        rawCard.bucket === 'need_practice' ||
        rawCard.bucket === 'learning' ||
        rawCard.bucket === 'review' ||
        rawCard.bucket === 'mastered'
          ? rawCard.bucket
          : status === 'need_practice'
            ? 'need_practice'
            : intervalDays >= 7
              ? 'mastered'
              : intervalDays >= 3
                ? 'review'
                : 'learning';
      const nextReviewAt = typeof rawCard.nextReviewAt === 'string' ? rawCard.nextReviewAt : '';
      const lastReviewedAt = typeof rawCard.lastReviewedAt === 'string' ? rawCard.lastReviewedAt : '';
      const reviewCount =
        typeof rawCard.reviewCount === 'number' && Number.isFinite(rawCard.reviewCount)
          ? Math.max(0, Math.trunc(rawCard.reviewCount))
          : 0;
      deck[cardKey] = {
        cardId,
        status,
        bucket,
        reviewCount,
        intervalDays,
        lastReviewedAt,
        nextReviewAt,
      };
    }
    if (Object.keys(deck).length > 0) {
      sanitized[courseId] = deck;
    }
  }
  return sanitized;
}

function pickNewerSrsEntry(localEntry: FlashcardSrsEntry, serverEntry: FlashcardSrsEntry): FlashcardSrsEntry {
  const localTs = Date.parse(localEntry.lastReviewedAt);
  const serverTs = Date.parse(serverEntry.lastReviewedAt);
  const localValid = Number.isFinite(localTs);
  const serverValid = Number.isFinite(serverTs);

  if (localValid && serverValid) {
    if (localTs > serverTs) return localEntry;
    if (serverTs > localTs) return serverEntry;
    return localEntry.reviewCount > serverEntry.reviewCount ? localEntry : serverEntry;
  }
  if (localValid && !serverValid) return localEntry;
  if (serverValid && !localValid) return serverEntry;
  return localEntry.reviewCount > serverEntry.reviewCount ? localEntry : serverEntry;
}

export function mergeFlashcardSrsByCourse(
  localSrs: Record<string, Record<string, FlashcardSrsEntry>>,
  serverSrs: Record<string, Record<string, FlashcardSrsEntry>>,
): Record<string, Record<string, FlashcardSrsEntry>> {
  const merged: Record<string, Record<string, FlashcardSrsEntry>> = {};
  const allCourses = new Set([...Object.keys(localSrs), ...Object.keys(serverSrs)]);
  for (const courseId of allCourses) {
    const localDeck = localSrs[courseId] ?? {};
    const serverDeck = serverSrs[courseId] ?? {};
    const allCards = new Set([...Object.keys(localDeck), ...Object.keys(serverDeck)]);
    const mergedDeck: Record<string, FlashcardSrsEntry> = {};
    for (const cardId of allCards) {
      const localCard = localDeck[cardId];
      const serverCard = serverDeck[cardId];
      if (localCard && serverCard) {
        mergedDeck[cardId] = pickNewerSrsEntry(localCard, serverCard);
      } else if (localCard) {
        mergedDeck[cardId] = localCard;
      } else if (serverCard) {
        mergedDeck[cardId] = serverCard;
      }
    }
    if (Object.keys(mergedDeck).length > 0) {
      merged[courseId] = mergedDeck;
    }
  }
  return merged;
}
