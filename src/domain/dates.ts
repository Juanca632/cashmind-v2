/**
 * Date helpers shared by the domain modules. Dates are `YYYY-MM-DD` strings (see types.ts).
 * Calendar maths runs in UTC so the device's time zone can never shift a day.
 */
import type { CycleRange, IsoDate } from './types';

/** Stands for "no start date yet" (R18): every movement is dated after it, so all of them count. */
export const EARLIEST_DATE: IsoDate = '0000-01-01';

const DAY_MS = 24 * 60 * 60 * 1000;

function toUtc(date: IsoDate): Date {
  return new Date(`${date}T00:00:00Z`);
}

function toIso(d: Date): IsoDate {
  return d.toISOString().slice(0, 10);
}

/**
 * The same day of the next month, or that month's last day when it is shorter.
 * 25 Nov → 25 Dec; 31 Jan → 28 Feb (29 in a leap year).
 */
export function addOneMonth(date: IsoDate): IsoDate {
  const d = toUtc(date);
  const year = d.getUTCFullYear();
  const month = d.getUTCMonth() + 1;
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return toIso(new Date(Date.UTC(year, month, Math.min(d.getUTCDate(), lastDay))));
}

/** The date `days` days after `date` (before it when negative). */
export function addDays(date: IsoDate, days: number): IsoDate {
  const d = toUtc(date);
  d.setUTCDate(d.getUTCDate() + days);
  return toIso(d);
}

/** Whole days from `from` to `to`: 0 for the same day, negative when `to` is earlier. */
export function daysBetween(from: IsoDate, to: IsoDate): number {
  return Math.round((toUtc(to).getTime() - toUtc(from).getTime()) / DAY_MS);
}

/** R2: whether a date falls inside a cycle (start included, next salary's day excluded). */
export function isInCycle(date: IsoDate, range: CycleRange): boolean {
  return date >= range.start && (range.nextStart === null || date < range.nextStart);
}
