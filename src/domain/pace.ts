/**
 * Spending pace: the cycle chart, its 🟢🟡🔴 status and "~X € a day" (R20, R22).
 * All amounts are integer cents. Contract only: every body throws until the module is built.
 */
import { addDays, addOneMonth, daysBetween, isInCycle } from './dates';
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

/**
 * R20, R22: how one movement changes the spending counted by the pace. Only the free balance
 * matters: expenses paid from it add, refunds into it subtract; everything else is 0.
 */
function paceChange(m: Movement): number {
  if (m.kind === 'expense' && m.fromPocketId === null) return m.amountCents;
  if (m.kind === 'refund' && m.toPocketId === null) return -m.amountCents;
  return 0;
}

/** R20, R22 */
export function spendingPace(input: PaceInput): Pace {
  const { movements, range, today, canSpendCents } = input;
  const estimatedEnd = addOneMonth(range.start);
  const totalDays = daysBetween(range.start, estimatedEnd);
  const dayNumber = daysBetween(range.start, today) + 1;

  // Spending per day of the cycle, up to and including today.
  const byDay = new Map<IsoDate, number>();
  for (const m of movements) {
    if (!isInCycle(m.date, range) || m.date > today) continue;
    const change = paceChange(m);
    if (change !== 0) byDay.set(m.date, (byDay.get(m.date) ?? 0) + change);
  }

  const points: PacePoint[] = [];
  let spentCents = 0;
  for (let i = 0; i < dayNumber; i++) {
    const date = addDays(range.start, i);
    spentCents += byDay.get(date) ?? 0;
    points.push({ date, spentCents });
  }

  const lineEndCents = spentCents + canSpendCents;
  const expectedCents = Math.round((lineEndCents * dayNumber) / totalDays);

  // Compared without rounding: spent vs lineEnd × dayNumber / totalDays, cross-multiplied.
  const spentScaled = spentCents * totalDays;
  const lineScaled = lineEndCents * dayNumber;
  let status: PaceStatus = 'red';
  if (spentScaled <= lineScaled) status = 'green';
  else if (spentScaled * 10 <= lineScaled * 11) status = 'yellow';

  // Edge case "salary late": from the estimated end on, no "~X € a day".
  const salaryLate = today >= estimatedEnd;
  const daysLeft = totalDays - dayNumber;
  let perDayCents: number | null = null;
  if (!salaryLate)
    perDayCents = daysLeft <= 0 ? canSpendCents : Math.floor(canSpendCents / daysLeft);

  return {
    estimatedEnd,
    totalDays,
    dayNumber,
    spentCents,
    lineEndCents,
    expectedCents,
    status,
    points,
    perDayCents,
    salaryLate,
  };
}
