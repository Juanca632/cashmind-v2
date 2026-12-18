/**
 * Spending by category for the statistics (R14, R22).
 * All amounts are integer cents. Contract only: every body throws until the module is built.
 */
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
  throw new Error('Not implemented');
}
