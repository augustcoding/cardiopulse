import type { StreakState } from '@/types/progress';
import { addDaysKey, daysBetweenKeys, todayKey } from '@/utils/date';

export const MAX_FREEZES = 5;
export const STREAK_FREEZE_COST = 120;
const MAX_FROZEN_DATES_LOGGED = 60;

export const EMPTY_STREAK: StreakState = {
  current: 0,
  longest: 0,
  lastActiveDate: null,
  freezes: 0,
  freezesUsedTotal: 0,
  frozenDates: [],
};

export interface StreakReconcileResult {
  state: StreakState;
  /** Number of streak freezes consumed during this reconcile. */
  freezesConsumed: number;
  /** True when the streak was lost (not enough freezes for the missed days). */
  broken: boolean;
  changed: boolean;
}

/**
 * Reconciles a stored streak with the current date:
 *  - last active today or yesterday → nothing to do.
 *  - one or more whole days missed → freezes are consumed automatically, one per
 *    missed day. If there are not enough freezes the streak resets to 0.
 *  - frozen days are bridged by moving `lastActiveDate` to yesterday, so completing
 *    a case today continues the streak.
 */
export function reconcileStreak(state: StreakState, now: Date = new Date()): StreakReconcileResult {
  const today = todayKey(now);
  const last = state.lastActiveDate;

  if (!last) {
    return { state, freezesConsumed: 0, broken: false, changed: false };
  }

  // Future-dated (clock changed) or already active today: normalise quietly.
  if (last >= today) {
    if (last === today) return { state, freezesConsumed: 0, broken: false, changed: false };
    const fixed: StreakState = { ...state, lastActiveDate: today };
    return { state: fixed, freezesConsumed: 0, broken: false, changed: true };
  }

  const gap = daysBetweenKeys(last, today) - 1; // whole missed days between last active and today
  if (gap <= 0) {
    return { state, freezesConsumed: 0, broken: false, changed: false };
  }

  if (state.current > 0 && gap <= state.freezes) {
    const missed: string[] = [];
    for (let i = 1; i <= gap; i += 1) missed.push(addDaysKey(last, i));
    const frozenDates = [...state.frozenDates, ...missed].slice(-MAX_FROZEN_DATES_LOGGED);
    const bridged: StreakState = {
      ...state,
      freezes: state.freezes - gap,
      freezesUsedTotal: state.freezesUsedTotal + gap,
      frozenDates,
      lastActiveDate: addDaysKey(today, -1),
    };
    return { state: bridged, freezesConsumed: gap, broken: false, changed: true };
  }

  if (state.current === 0 && !state.lastActiveDate) {
    return { state, freezesConsumed: 0, broken: false, changed: false };
  }

  // Not enough freezes (or streak already 0): streak is broken.
  const brokenState: StreakState = { ...state, current: 0, lastActiveDate: null };
  return { state: brokenState, freezesConsumed: 0, broken: state.current > 0, changed: true };
}

export interface StreakActivityResult {
  state: StreakState;
  /** True when this activity counted toward today's streak (first activity today). */
  extended: boolean;
  /** True if the streak was broken before this activity. */
  wasBroken: boolean;
  freezesConsumed: number;
  /** Previous streak value before this activity. */
  previous: number;
}

/**
 * Records one day of learning activity. Call once per completed case attempt.
 * A second attempt on the same day never double-counts the streak.
 */
export function recordStreakActivity(state: StreakState, now: Date = new Date()): StreakActivityResult {
  const reconciled = reconcileStreak(state, now);
  const base = reconciled.state;
  const today = todayKey(now);
  const yesterday = addDaysKey(today, -1);

  if (base.lastActiveDate === today) {
    return {
      state: base,
      extended: false,
      wasBroken: reconciled.broken,
      freezesConsumed: reconciled.freezesConsumed,
      previous: base.current,
    };
  }

  const continues = base.lastActiveDate === yesterday && base.current > 0;
  const next: number = continues ? base.current + 1 : 1;

  return {
    state: {
      ...base,
      current: next,
      longest: Math.max(base.longest, next),
      lastActiveDate: today,
    },
    extended: true,
    wasBroken: reconciled.broken || (base.current === 0 && base.longest > 0),
    freezesConsumed: reconciled.freezesConsumed,
    previous: base.current,
  };
}

/** The streak value that should be displayed right now (0 if it has lapsed). */
export function visibleStreak(state: StreakState, now: Date = new Date()): number {
  return reconcileStreak(state, now).state.current;
}

/** True when today's activity has already been logged. */
export function isActiveToday(state: StreakState, now: Date = new Date()): boolean {
  return state.lastActiveDate === todayKey(now);
}

/** Days until the current streak lapses without a freeze (0 = must study today). */
export function daysUntilStreakLapses(state: StreakState, now: Date = new Date()): number {
  const reconciled = reconcileStreak(state, now).state;
  if (reconciled.current === 0 || !reconciled.lastActiveDate) return 0;
  const today = todayKey(now);
  if (reconciled.lastActiveDate === today) return reconciled.freezes + 1;
  // Active yesterday: misses today would consume a freeze if available, else lapse.
  return reconciled.freezes;
}
