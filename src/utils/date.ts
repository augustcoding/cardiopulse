/**
 * Local-time calendar helpers. Dates are stored as local `YYYY-MM-DD` keys so
 * streaks and spaced repetition follow the user's own midnight, not UTC.
 */

const MS_PER_DAY = 24 * 60 * 60 * 1000;

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

export function pad2(n: number): string {
  return n < 10 ? `0${n}` : `${n}`;
}

/** Local calendar date key, e.g. `2026-12-29`. */
export function toDateKey(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function todayKey(now: Date = new Date()): string {
  return toDateKey(now);
}

/** Parses a `YYYY-MM-DD` key into a local-midnight Date. */
export function fromDateKey(key: string): Date {
  const parts = key.split('-');
  const y = Number(parts[0] ?? '1970');
  const m = Number(parts[1] ?? '01');
  const d = Number(parts[2] ?? '01');
  return new Date(y, m - 1, d, 0, 0, 0, 0);
}

export function isValidDateKey(key: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) return false;
  const date = fromDateKey(key);
  return toDateKey(date) === key;
}

export function addDaysKey(key: string, days: number): string {
  const date = fromDateKey(key);
  date.setDate(date.getDate() + days);
  return toDateKey(date);
}

/** Whole calendar days from `fromKey` to `toKey` (positive when `toKey` is later). */
export function daysBetweenKeys(fromKey: string, toKey: string): number {
  const from = fromDateKey(fromKey);
  const to = fromDateKey(toKey);
  return Math.round((to.getTime() - from.getTime()) / MS_PER_DAY);
}

/** Monday-based start of the week containing `date`, as a local date key. */
export function getWeekStartKey(date: Date): string {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const day = d.getDay(); // 0 = Sunday
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  return toDateKey(d);
}

/** Monday = 0 ... Sunday = 6. */
export function weekDayIndex(date: Date): number {
  const day = date.getDay();
  return day === 0 ? 6 : day - 1;
}

export function formatShortDate(key: string): string {
  const d = fromDateKey(key);
  return `${MONTHS[d.getMonth()] ?? ''} ${d.getDate()}`;
}

export function formatLongDate(date: Date): string {
  return `${WEEKDAYS[date.getDay()] ?? ''}, ${MONTHS[date.getMonth()] ?? ''} ${date.getDate()}`;
}

export function formatDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${MONTHS[d.getMonth()] ?? ''} ${d.getDate()}, ${d.getFullYear()}`;
}

export function daysSinceKey(key: string, now: Date = new Date()): number {
  return Math.max(0, daysBetweenKeys(key, toDateKey(now)));
}

/** "3d 4h" style countdown until the next local midnight-based week start. */
export function formatCountdownToNextWeek(now: Date = new Date()): string {
  const weekStart = fromDateKey(getWeekStartKey(now));
  const nextWeek = new Date(weekStart.getTime());
  nextWeek.setDate(nextWeek.getDate() + 7);
  const ms = Math.max(0, nextWeek.getTime() - now.getTime());
  const totalHours = Math.floor(ms / (60 * 60 * 1000));
  const days = Math.floor(totalHours / 24);
  const hours = totalHours % 24;
  if (days > 0) return `${days}d ${hours}h`;
  const minutes = Math.floor((ms % (60 * 60 * 1000)) / 60000);
  return `${hours}h ${minutes}m`;
}
