/**
 * Setting up the plan: what a fixed cost needs (R17, R18, R22), the savings % as typed, and the
 * salary the plan is compared with (R23). The calculations are in `cycles.ts`.
 */
import { cycleGoal } from './cycles';
import { EARLIEST_DATE } from './dates';
import type { Category, IsoDate, Movement } from './types';

export interface FixedCostFields {
  name: string;
  /** `null` when the typed text is not a valid amount (see `parseEuros`). */
  amountCents: number | null;
  /** `null` until one is chosen. */
  nextDate: IsoDate | null;
  category: Category | null;
}

/** One entry per wrong field. */
export interface FixedCostErrors {
  name?: 'required';
  amount?: 'invalid';
  nextDate?: 'required' | 'before_start';
  category?: 'required';
}

/**
 * Checks a fixed cost before saving it. An empty object means that it can be saved.
 * - The name cannot be empty or only spaces.
 * - The amount must be a whole number of cents greater than 0.
 * - The next payment can be past or future, but not before the start date (R18).
 */
export function validateFixedCost(
  fields: FixedCostFields,
  startDate: IsoDate = EARLIEST_DATE,
): FixedCostErrors {
  const { name, amountCents, nextDate, category } = fields;
  const errors: FixedCostErrors = {};
  if (name.trim() === '') errors.name = 'required';
  if (amountCents === null || !Number.isSafeInteger(amountCents) || amountCents <= 0) {
    errors.amount = 'invalid';
  }
  if (nextDate === null) errors.nextDate = 'required';
  else if (nextDate < startDate) errors.nextDate = 'before_start';
  if (category === null) errors.category = 'required';
  return errors;
}

/**
 * The savings % as typed: '20' → 20. `null` when it is not a whole number from 0 to 100.
 * Spaces around it are ignored; signs, decimals and any other character are not accepted.
 */
export function parsePercent(text: string): number | null {
  const digits = text.trim();
  if (!/^[0-9]+$/.test(digits)) return null;
  const percent = Number(digits);
  return percent <= 100 ? percent : null;
}

/**
 * R23: the last recorded salary: the one with the latest date or, on the same day, the one with
 * the highest id. `null` without salaries. The order of the list does not matter.
 */
export function lastSalary(movements: readonly Movement[]): Movement | null {
  return movements.reduce<Movement | null>((last, movement) => {
    if (movement.kind !== 'salary') return last;
    const isLater =
      !last || movement.date > last.date || (movement.date === last.date && movement.id > last.id);
    return isLater ? movement : last;
  }, null);
}

export interface PlanPart {
  /** Negative only in `free`, when the fixed costs are more than the salary (R24). */
  amountCents: number;
  /** From 0 to 1, for the bar. The three add up to 1. */
  share: number;
}

export interface PlanSplit {
  salaryCents: number;
  fixed: PlanPart;
  savings: PlanPart;
  free: PlanPart;
}

/**
 * R3, R24: where a salary goes with this plan: the fixed costs, the goal (at most what is left
 * after them) and the rest, which add up to the salary. `null` without a salary: there is nothing
 * to split.
 */
export function planSplit(
  salaryCents: number | null,
  fixedCostsCents: number,
  savingsPercent: number,
): PlanSplit | null {
  if (salaryCents === null || salaryCents <= 0) return null;
  const goalCents = cycleGoal(salaryCents, savingsPercent, fixedCostsCents);
  // Fixed costs above the salary fill the bar.
  const wholeCents = Math.max(salaryCents, fixedCostsCents);
  const part = (amountCents: number): PlanPart => ({
    amountCents,
    share: Math.max(0, amountCents) / wholeCents,
  });
  return {
    salaryCents,
    fixed: part(fixedCostsCents),
    savings: part(goalCents),
    free: part(salaryCents - fixedCostsCents - goalCents),
  };
}
