import type { CardProgress, ReviewRating } from '@/types/progress';
import { addDaysKey, todayKey } from '@/utils/date';

/**
 * Lightweight local spaced-repetition scheduler (Leitner/SM-2 hybrid):
 *   Again → due again today (0 day interval), lapse count +1
 *   Good  → 1 day for a new/lapsed card, then ×2.2 each success
 *   Easy  → 3 days for a new card, then ×2.8 + 1 each success
 * Everything is stored locally — no account or sync required.
 */

export function cardKey(caseId: string, cardId: string): string {
  return `${caseId}::${cardId}`;
}

export function newCardProgress(caseId: string, cardId: string, today: string = todayKey()): CardProgress {
  return {
    key: cardKey(caseId, cardId),
    caseId,
    cardId,
    dueDate: today,
    intervalDays: 0,
    reps: 0,
    lapses: 0,
    lastReviewedAt: null,
    lastRating: null,
  };
}

/** Interval (in days) that a rating would schedule, given the current progress. */
export function intervalForRating(progress: Pick<CardProgress, 'intervalDays' | 'reps'> | undefined, rating: ReviewRating): number {
  const prevInterval = progress?.intervalDays ?? 0;
  const reps = progress?.reps ?? 0;

  if (rating === 'again') return 0;

  if (rating === 'good') {
    if (reps === 0 || prevInterval <= 0) return 1;
    return Math.max(1, Math.round(prevInterval * 2.2));
  }

  // easy
  if (reps === 0 || prevInterval <= 0) return 3;
  return Math.max(3, Math.round(Math.max(1, prevInterval) * 2.8) + 1);
}

export function scheduleCard(
  previous: CardProgress | undefined,
  caseId: string,
  cardId: string,
  rating: ReviewRating,
  now: Date = new Date(),
): CardProgress {
  const base = previous ?? newCardProgress(caseId, cardId, todayKey(now));
  const today = todayKey(now);
  const intervalDays = intervalForRating(base, rating);

  if (rating === 'again') {
    return {
      ...base,
      dueDate: today,
      intervalDays: 0,
      reps: base.reps,
      lapses: base.lapses + 1,
      lastReviewedAt: now.toISOString(),
      lastRating: 'again',
    };
  }

  return {
    ...base,
    dueDate: addDaysKey(today, intervalDays),
    intervalDays,
    reps: base.reps + 1,
    lastReviewedAt: now.toISOString(),
    lastRating: rating,
  };
}

export function isDue(progress: CardProgress, today: string = todayKey()): boolean {
  return progress.dueDate <= today;
}

export function isNewCard(progress: CardProgress): boolean {
  return progress.reps === 0 && progress.lastReviewedAt === null;
}

export function formatIntervalLabel(days: number): string {
  if (days <= 0) return 'Today';
  if (days === 1) return '1 day';
  if (days < 30) return `${days} days`;
  const months = days / 30;
  return months >= 12 ? `${(months / 12).toFixed(1)} yr` : `${months.toFixed(1)} mo`;
}

/** Human label for what a rating button will schedule, e.g. "Good · 4 days". */
export function previewRating(progress: CardProgress | undefined, rating: ReviewRating): { days: number; label: string } {
  const days = intervalForRating(progress, rating);
  return { days, label: rating === 'again' ? 'Again · 10 min' : `${rating === 'good' ? 'Good' : 'Easy'} · ${formatIntervalLabel(days)}` };
}

/** Orders a deck: due cards first (most overdue first), then the rest by due date. */
export function sortDeck(cards: CardProgress[], today: string = todayKey()): CardProgress[] {
  const due = cards.filter((c) => isDue(c, today)).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const upcoming = cards.filter((c) => !isDue(c, today)).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  return [...due, ...upcoming];
}

/** Local streak day count for a deck (how many consecutive days up to today had a review). */
export function countDue(cards: CardProgress[], today: string = todayKey()): number {
  return cards.filter((c) => isDue(c, today)).length;
}
