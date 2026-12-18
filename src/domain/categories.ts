/**
 * Spending by category for the statistics (R14, R22).
 * All amounts are integer cents. Contract only: every body throws until the module is built.
 */
import { isInCycle } from './dates';
import { CATEGORIES } from './types';
import type { Category, CycleRange, Movement } from './types';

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
