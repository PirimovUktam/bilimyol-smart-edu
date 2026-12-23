// Pure helpers for the admin notification composer and history.
import type { AudienceType, BroadcastInput, BroadcastKind, NotificationKind } from '../../types';

export const TITLE_MIN = 3;
export const TITLE_MAX = 120;
export const BODY_MIN = 1;
export const BODY_MAX = 2000;
export const SEND_ALL_CONFIRM = 'YUBORIŞ';

export const BROADCAST_KINDS: BroadcastKind[] = ['news', 'announcement', 'course_update', 'system', 'warning'];
export const AUDIENCE_TYPES: AudienceType[] = ['all', 'students', 'teachers', 'organization', 'group'];

export type PillTone = 'green' | 'red' | 'amber' | 'brand' | 'slate' | 'sky';

export const BROADCAST_KIND_TONES: Record<BroadcastKind, PillTone> = {
  news: 'brand',
  announcement: 'amber',
  course_update: 'sky',
  system: 'slate',
  warning: 'red',
};

export const NOTIFICATION_KIND_TONES: Record<NotificationKind, PillTone> = {
  ...BROADCAST_KIND_TONES,
  support_reply: 'green',
};

export function audienceNeedsTarget(type: AudienceType): boolean {
  return type === 'organization' || type === 'group';
}

export interface CharCounter { length: number; max: number; remaining: number; over: boolean; under: boolean; label: string }

/** Counter for an input, measured on the trimmed value like the server does. */
export function charCounter(value: string, min: number, max: number): CharCounter {
  const length = value.trim().length;
  return { length, max, remaining: max - length, over: length > max, under: length < min, label: `${length}/${max}` };
}

export type BroadcastErrors = Partial<Record<'title' | 'body' | 'kind' | 'audience', string>>;

/** Mirrors `admin_send_broadcast` validation. */
export function validateBroadcast(input: BroadcastInput): BroadcastErrors {
  const errors: BroadcastErrors = {};
  const title = input.title.trim().length;
  const body = input.body.trim().length;
  if (title < TITLE_MIN || title > TITLE_MAX) errors.title = `Sarlavha ${TITLE_MIN}–${TITLE_MAX} belgidan iborat bölişi kerak.`;
  if (body < BODY_MIN || body > BODY_MAX) errors.body = `Xabar matni ${BODY_MIN}–${BODY_MAX} belgidan iborat bölişi kerak.`;
  if (!BROADCAST_KINDS.includes(input.kind)) errors.kind = 'Xabar turini tanlang.';
  if (!AUDIENCE_TYPES.includes(input.audience_type)) errors.audience = 'Auditoriyani tanlang.';
  else if (audienceNeedsTarget(input.audience_type) && !input.audience_id) {
    errors.audience = input.audience_type === 'organization' ? 'Taşkilotni tanlang.' : 'Guruhni tanlang.';
  }
  return errors;
}

/** Payload for `sendBroadcast`: trimmed text, `audience_id` only when the audience needs one. */
export function cleanBroadcast(input: BroadcastInput): BroadcastInput {
  return {
    title: input.title.trim(),
    body: input.body.trim(),
    kind: input.kind,
    audience_type: input.audience_type,
    audience_id: audienceNeedsTarget(input.audience_type) ? input.audience_id || null : null,
  };
}

/** Sending to everyone requires typing the confirmation word. */
export function confirmWordFor(type: AudienceType): string | undefined {
  return type === 'all' ? SEND_ALL_CONFIRM : undefined;
}

/** Whether the audience-size query can run (complete selection). */
export function audienceQueryKey(type: AudienceType, id: string | null | undefined): string | null {
  if (audienceNeedsTarget(type)) return id ? `${type}:${id}` : null;
  return type;
}

/** Read share as integer percent (0 when there were no recipients). */
export function readRate(read: number, recipients: number): number {
  if (!recipients || recipients <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round((read / recipients) * 100)));
}
