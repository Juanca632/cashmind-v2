/**
 * Between JavaScript dates and our `YYYY-MM-DD` text, always in the phone's own time zone.
 * `toISOString()` must not be used for this: it is UTC, so just after midnight in Spain it
 * still gives yesterday.
 */
import type { IsoDate } from '@/domain/types';

export function toIsoDate(date: Date): IsoDate {
  const year = String(date.getFullYear()).padStart(4, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/** Noon of that day, so that a clock change can never move it to another day. */
export function toLocalDate(date: IsoDate): Date {
  const [year, month, day] = date.split('-').map(Number);
  return new Date(year, month - 1, day, 12);
}

export function today(): IsoDate {
  return toIsoDate(new Date());
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** '2026-12-05' → '5 Dec 2026' */
export function formatDate(date: IsoDate): string {
  return `${formatDay(date)} ${Number(date.slice(0, 4))}`;
}

/** '2026-12-05' → '5 Dec' */
export function formatDay(date: IsoDate): string {
  const [, month, day] = date.split('-').map(Number);
  return `${day} ${MONTHS[month - 1]}`;
}
