/**
 * Recording and correcting movements: what can be saved (R12, R22, R28) and what a correction
 * does to the balance (R27, D2, D3).
 */
import { totalBalance } from './balances';
import { EARLIEST_DATE } from './dates';
import type { Category, Cycle, IsoDate, Movement, MovementKind } from './types';

/** The kinds the user records by hand (R12). Transfers and openings have their own features. */
export const RECORDABLE_KINDS = [
  'expense',
  'salary',
  'other_income',
  'refund',
] as const satisfies readonly MovementKind[];
export type RecordableKind = (typeof RECORDABLE_KINDS)[number];

export interface MovementFields {
  kind: MovementKind;
  /** `null` when the typed text is not a valid amount (see `parseEuros`). */
  amountCents: number | null;
  date: IsoDate;
  category: Category | null;
}

/** One entry per wrong field. */
export interface MovementErrors {
  amount?: 'invalid';
  date?: 'future' | 'before_start';
  category?: 'required' | 'not_allowed';
}

/** R22: expenses and refunds have a category; every other kind has none. */
export function needsCategory(kind: MovementKind): boolean {
  return kind === 'expense' || kind === 'refund';
}

/**
 * Checks a movement before saving it. An empty object means that it can be saved.
 * - The amount must be a whole number of cents greater than 0 (D3).
 * - The date can be up to today, today included (R28), and not before the start date (R18).
 * - The category is required or not allowed, depending on the kind (R22).
 */
export function validateMovement(
  fields: MovementFields,
  today: IsoDate,
  startDate: IsoDate = EARLIEST_DATE,
): MovementErrors {
  const { kind, amountCents, date, category } = fields;
  const errors: MovementErrors = {};
  if (amountCents === null || !Number.isSafeInteger(amountCents) || amountCents <= 0) {
    errors.amount = 'invalid';
  }
  if (date > today) errors.date = 'future';
  else if (date < startDate) errors.date = 'before_start';
  if (needsCategory(kind) && category === null) errors.category = 'required';
  if (!needsCategory(kind) && category !== null) errors.category = 'not_allowed';
  return errors;
}

/**
 * R27: how much the current total balance changes when `before` becomes `after`, or when it is
 * deleted (`after` = `null`). Only movements dated on or after `startDate` count (D1).
 */
export function balanceEffect(
  before: Movement,
  after: Movement | null,
  startDate: IsoDate,
): number {
  return totalBalance(after ? [after] : [], startDate) - totalBalance([before], startDate);
}

/** The cycle that takes the place of one whose salary is deleted (D2): the one before it. */
export function previousCycle(cycle: Cycle, cycles: readonly Cycle[]): Cycle | null {
  const { startDate, id } = cycle;
  return currentCycle(
    cycles.filter((c) => c.startDate < startDate || (c.startDate === startDate && c.id < id)),
  );
}

/** The cycle that started last, or `null` before the first salary. The order does not matter. */
export function currentCycle(cycles: readonly Cycle[]): Cycle | null {
  // Two cycles on the same day: the one recorded last is the current one.
  return cycles.reduce<Cycle | null>(
    (latest, cycle) =>
      !latest ||
      cycle.startDate > latest.startDate ||
      (cycle.startDate === latest.startDate && cycle.id > latest.id)
        ? cycle
        : latest,
    null,
  );
}

/** R27: whether a date is before the start of the current cycle. `false` without cycles. */
export function isInPreviousCycle(date: IsoDate, cycles: readonly Cycle[]): boolean {
  const current = currentCycle(cycles);
  return current !== null && date < current.startDate;
}
