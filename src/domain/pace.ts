/**
 * Spending pace: the cycle chart, its 🟢🟡🔴 status and "~X € a day" (R20, R22).
 * All amounts are integer cents.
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
  /** Where the line is today: lineEnd × dayNumber / totalDays, and lineEnd once it is late. */
  expectedCents: number;
  /** 🟢 at or below the line · 🟡 up to +10 % · 🔴 more than +10 %, or can spend below 0. */
  status: PaceStatus;
  /** One point per day from the start to today, for the chart. */
  points: PacePoint[];
  /**
   * "~X € a day until [estimatedEnd]" = can spend / days left, rounded down to the cent;
   * on the last day, all of can spend. `null` when `salaryLate` or `overspent`.
   */
  perDayCents: number | null;
  /** Edge case: today is on or after the estimated end and no salary has opened a new cycle. */
  salaryLate: boolean;
  /** Can spend is below 0. */
  overspent: boolean;
  /** Which sentence goes with the status. */
  allowance: PaceAllowance;
}

/**
 * How much I can spend a day, ready to show. `nothing`: not even one cent a day.
 * `cents` is in whole euros rounded down, or has cents below 1 €.
 */
export type PaceAllowance =
  { kind: 'late' | 'overspent' | 'nothing' } | { kind: 'per_day' | 'last_day'; cents: number };

/** From 0 to 1: `x` is the time, `y` the money, growing upwards. */
export interface ChartPoint {
  x: number;
  y: number;
}

export interface PaceChart {
  /** The spending: starts at 0 €, then one point at the end of each day up to today. */
  spent: ChartPoint[];
  /** The straight line. It goes on flat after the estimated end. */
  line: ChartPoint[];
  /** The last day drawn: the estimated end, or today when the salary is late. */
  endDate: IsoDate;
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

  // Spending per day of the cycle.
  const byDay = new Map<IsoDate, number>();
  for (const m of movements) {
    if (!isInCycle(m.date, range)) continue;
    const change = paceChange(m);
    if (change === 0) continue;
    // Only when the date of the phone goes back. Can spend already counts it, so it counts here
    // too: without it, the line would end too low and the status could be green.
    const date = m.date > today ? today : m.date;
    byDay.set(date, (byDay.get(date) ?? 0) + change);
  }

  const points: PacePoint[] = [];
  let spentCents = 0;
  for (let i = 0; i < dayNumber; i++) {
    const date = addDays(range.start, i);
    spentCents += byDay.get(date) ?? 0;
    points.push({ date, spentCents });
  }

  const lineEndCents = spentCents + canSpendCents;
  // From the estimated end on, the line stays at its end.
  const lineDay = Math.min(dayNumber, totalDays);
  const expectedCents = Math.round((lineEndCents * lineDay) / totalDays);

  // Compared without rounding: spent vs lineEnd × lineDay / totalDays, cross-multiplied.
  const spentScaled = spentCents * totalDays;
  const lineScaled = lineEndCents * lineDay;
  const overspent = canSpendCents < 0;
  let status: PaceStatus = 'red';
  if (overspent) status = 'red';
  else if (spentScaled <= lineScaled) status = 'green';
  else if (spentScaled * 10 <= lineScaled * 11) status = 'yellow';

  // Edge case "salary late": from the estimated end on, no "~X € a day".
  const salaryLate = today >= estimatedEnd;
  const daysLeft = totalDays - dayNumber;
  let perDayCents: number | null = null;
  if (!salaryLate && !overspent)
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
    overspent,
    allowance: allowanceOf(perDayCents, salaryLate, daysLeft <= 0),
  };
}

function allowanceOf(
  perDayCents: number | null,
  salaryLate: boolean,
  lastDay: boolean,
): PaceAllowance {
  if (salaryLate) return { kind: 'late' };
  if (perDayCents === null) return { kind: 'overspent' };
  if (perDayCents === 0) return { kind: 'nothing' };
  // Whole euros, but never "~0 €".
  const cents = perDayCents < 100 ? perDayCents : perDayCents - (perDayCents % 100);
  return { kind: lastDay ? 'last_day' : 'per_day', cents };
}

/** R20: the chart, scaled to fit. Amounts below 0 are drawn at 0. */
export function paceChart(pace: Pace): PaceChart {
  const { points, dayNumber, totalDays, lineEndCents, salaryLate, estimatedEnd } = pace;
  const days = Math.max(dayNumber, totalDays);
  // At least one cent, so that an empty chart does not divide by 0.
  const top = points.reduce((max, p) => Math.max(max, p.spentCents), Math.max(1, lineEndCents));
  const y = (cents: number) => Math.max(0, cents) / top;

  const start = { x: 0, y: 0 };
  const lineEnd = { x: totalDays / days, y: y(lineEndCents) };
  return {
    spent: [start, ...points.map((p, i) => ({ x: (i + 1) / days, y: y(p.spentCents) }))],
    line: salaryLate ? [start, lineEnd, { ...lineEnd, x: 1 }] : [start, lineEnd],
    endDate: salaryLate ? points[points.length - 1].date : estimatedEnd,
  };
}
