/**
 * Spending pace: the cycle chart, its 🟢🟡🔴 status and "~X € a day" (R20, R22).
 * All amounts are integer cents. Contract only: every body throws until the module is built.
 */
import type { CycleRange, IsoDate, Movement } from './types';

export type PaceStatus = 'green' | 'yellow' | 'red';

export interface PaceInput {
  movements: readonly Movement[];
  /** The current cycle (R2). */
  range: CycleRange;
  today: IsoDate;
  /** "Can spend" right now (R6), computed by the caller with balances.ts and cycles.ts. */
  canSpendCents: number;
}

export interface PacePoint {
  date: IsoDate;
  /** Spending counted by the pace, cumulative up to and including this day. */
  spentCents: number;
}

export interface Pace {
  /** R20: same day of the next month as the cycle's start. Used only here, never for money. */
  estimatedEnd: IsoDate;
  /** Days from the start to the estimated end: 30 from 25 Nov to 25 Dec. */
  totalDays: number;
  /** Today's day in the cycle: the start is day 1. */
  dayNumber: number;
  /**
   * Spending counted by the pace so far (R20, R22): expenses paid from the free balance
   * minus refunds into it.
   */
  spentCents: number;
  /** The line's end: spent + what I can still spend. */
  lineEndCents: number;
  /** Where the line is today: lineEnd × dayNumber / totalDays. */
  expectedCents: number;
  /** 🟢 at or below the line · 🟡 up to +10 % · 🔴 more than +10 %. */
  status: PaceStatus;
  /** One point per day from the start to today, for the chart. */
  points: PacePoint[];
  /**
   * "~X € a day until [estimatedEnd]" = can spend / days left, rounded down to the cent;
   * on the last day, all of can spend. `null` when `salaryLate`.
   */
  perDayCents: number | null;
  /** Edge case: today is on or after the estimated end and no salary has opened a new cycle. */
  salaryLate: boolean;
}

/** R20, R22 */
export function spendingPace(input: PaceInput): Pace {
  throw new Error('Not implemented');
}
