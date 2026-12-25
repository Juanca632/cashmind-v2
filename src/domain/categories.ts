/**
 * Spending by category for the statistics (R14, R22).
 * All amounts are integer cents.
 */
import { isInCycle } from './dates';
import { currentCycle } from './movementRules';
import { CATEGORIES } from './types';
import type { Category, Cycle, CycleRange, IsoDate, Movement } from './types';

/**
 * R14, R22: spending per category within the range. **Every** expense counts (fixed costs,
 * budget and savings pocket payments included); each refund is subtracted from its category.
 * Every category is present, at 0 when nothing was spent. D1 does not apply: imported history
 * dated before the start date counts too (R21).
 */
export function spendingByCategory(
  movements: readonly Movement[],
  range: CycleRange,
): Record<Category, number> {
  const totals = Object.fromEntries(CATEGORIES.map((c) => [c, 0])) as Record<Category, number>;
  for (const m of movements) {
    if (m.category === null || !isInCycle(m.date, range)) continue;
    // R14: a refund is subtracted from its category, wherever the money went back to.
    if (m.kind === 'expense') totals[m.category] += m.amountCents;
    else if (m.kind === 'refund') totals[m.category] -= m.amountCents;
  }
  return totals;
}

export interface CategorySpending {
  category: Category;
  /** Never 0. Below 0 when I got back more than I spent (R14). */
  amountCents: number;
  /** The length of its bar: 1 for the largest category. `null`, without a bar, below 0. */
  share: number | null;
}

export interface CycleSpending {
  /** The first day that counts. */
  since: IsoDate;
  /** The sum of the rows. */
  totalCents: number;
  /** The largest first; on a tie, in the order of R22. */
  rows: CategorySpending[];
}

export interface CycleSpendingInput {
  cycles: readonly Cycle[];
  movements: readonly Movement[];
  /** R18: what counts before the first salary starts here. */
  startDate: IsoDate;
}

/** R14, R22: the spending of the current cycle, only with the categories that are not at 0. */
export function cycleSpending({ cycles, movements, startDate }: CycleSpendingInput): CycleSpending {
  const since = currentCycle(cycles)?.startDate ?? startDate;
  const totals = spendingByCategory(movements, { start: since, nextStart: null });
  // `sort` keeps the order of CATEGORIES on a tie.
  const spent = CATEGORIES.filter((category) => totals[category] !== 0).sort(
    (a, b) => totals[b] - totals[a],
  );
  const largest = spent.length > 0 ? totals[spent[0]] : 0;
  return {
    since,
    totalCents: spent.reduce((sum, category) => sum + totals[category], 0),
    rows: spent.map((category) => {
      const amountCents = totals[category];
      return { category, amountCents, share: amountCents > 0 ? amountCents / largest : null };
    }),
  };
}
