/**
 * The first screen: the three numbers, its warnings and the movements of the cycle
 * (R1, R2, R6, R8, R11, R15, R24). All amounts are integer cents.
 */
import { canSpend, freeBalance, totalBalance } from './balances';
import { salaryCoversFixedCosts } from './cycles';
import { rowDate, type ListRow } from './movementList';
import { currentCycle } from './movementRules';
import { cycleSavings, type CycleSavings } from './savings';
import type { Cycle, IsoDate, Movement, Pocket } from './types';

export interface HomeSummary {
  /** R1: all the money in the account. */
  balanceCents: number;
  /** R6: negative when I spent more than my plan allows. */
  canSpendCents: number;
  /** Can spend is below 0. */
  overspent: boolean;
  /** R11: of the current cycle; `null` before the first salary. */
  savings: CycleSavings | null;
  /** R11: something is still to save, so the app reminds me. */
  savingsPending: boolean;
  /**
   * R24: the salary of the current cycle does not cover the fixed costs that the plan had when
   * it was recorded (`fixedReservedCents`). `false` before the first salary.
   */
  salaryTooLow: boolean;
}

export interface HomeInput {
  cycles: readonly Cycle[];
  movements: readonly Movement[];
  pockets: readonly Pocket[];
  /** D1: only movements dated on or after it count for the balances. */
  startDate: IsoDate;
}

/** R6, R11, R15, R24. Before the first salary nothing is pending, so I can spend all that is free. */
export function homeSummary({ cycles, movements, pockets, startDate }: HomeInput): HomeSummary {
  const savings = cycleSavings(cycles, movements, pockets);
  const canSpendCents = canSpend(freeBalance(movements, startDate), savings?.pendingCents ?? 0);
  const cycle = currentCycle(cycles);
  const salary = cycle && movements.find(({ id }) => id === cycle.salaryMovementId);
  return {
    balanceCents: totalBalance(movements, startDate),
    canSpendCents,
    overspent: canSpendCents < 0,
    savings,
    savingsPending: savings !== null && savings.pendingCents > 0,
    salaryTooLow: salary
      ? !salaryCoversFixedCosts(salary.amountCents, cycle.fixedReservedCents)
      : false,
  };
}

/**
 * R2, R15: the rows dated on or after the start of the current cycle, in the order they came.
 * All of them before the first salary.
 */
export function rowsOfCycle(rows: readonly ListRow[], cycles: readonly Cycle[]): ListRow[] {
  const cycle = currentCycle(cycles);
  return cycle ? rows.filter((row) => rowDate(row) >= cycle.startDate) : [...rows];
}
