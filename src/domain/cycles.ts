/**
 * Cycles: open a cycle from a salary, set aside the fixed costs, the savings goal,
 * pending savings and "Done for this cycle" (R2–R5, R11, R13, R17, R19, R23, R24, R26, D2).
 * All amounts are integer cents. Contract only: every body throws until the module is built.
 */
import type { Cycle, CycleRange, FixedExpense, Movement, MovementDraft } from './types';

/**
 * R4, R17: what is set aside when a salary arrives: **one payment of each active fixed cost**,
 * whatever its frequency. Cancelled fixed costs (`active: false`) do not count.
 */
export function fixedCostsReserve(fixedExpenses: readonly FixedExpense[]): number {
  throw new Error('Not implemented');
}

/**
 * R3, R13, R24: the cycle's savings goal = `savingsPercent` % of the **salary**, capped at what
 * is left after the fixed costs (never below 0). Other income never changes it (R13).
 */
export function cycleGoal(
  salaryCents: number,
  savingsPercent: number,
  fixedReservedCents: number,
): number {
  throw new Error('Not implemented');
}

/** R24: `false` when the salary does not even cover the fixed costs; the app shows a warning. */
export function salaryCoversFixedCosts(salaryCents: number, fixedReservedCents: number): boolean {
  throw new Error('Not implemented');
}

export interface OpenCycleInput {
  /** The movement of kind `salary` that opens the cycle (R12). */
  salary: Movement;
  /** The plan's savings % at the moment the salary is recorded, integer 0–100 (R19). */
  savingsPercent: number;
  fixedExpenses: readonly FixedExpense[];
  /** The "Fixed costs" pocket that receives the reserve. */
  fixedPocketId: number;
}

export interface OpenedCycle {
  /** The snapshot data/ stores (R19): later plan changes never rewrite it. */
  cycle: Omit<Cycle, 'id'>;
  /**
   * R4: the transfer of the reserve from the free balance to the fixed costs pocket, dated on
   * the salary's day. `null` when there is nothing to set aside.
   */
  reserve: MovementDraft | null;
  /** R24 */
  salaryCoversFixedCosts: boolean;
}

/** R2, R3, R4, R12, R19, R24: everything that happens the day a salary arrives. */
export function openCycle(input: OpenCycleInput): OpenedCycle {
  throw new Error('Not implemented');
}

/**
 * D2: the salary's amount was edited. The cycle keeps its stored % and reserve;
 * returns the new goal.
 */
export function recalculateGoal(cycle: Cycle, newSalaryCents: number): number {
  throw new Error('Not implemented');
}

/**
 * R11, R26: money moved into savings pockets **minus** money taken out of them to the free
 * balance, within the cycle, never below 0. Only transfers between the free balance and a
 * savings pocket count; an expense paid from a savings pocket does not (R26).
 */
export function savedThisCycle(
  movements: readonly Movement[],
  range: CycleRange,
  savingsPocketIds: ReadonlySet<number>,
): number {
  throw new Error('Not implemented');
}

/** R11: goal − saved this cycle, never below 0; 0 after "Done for this cycle". */
export function pendingSavings(goalCents: number, savedCents: number, done: boolean): number {
  throw new Error('Not implemented');
}

/**
 * R5, R17, D3: the automatic payment of a fixed cost on its date. Returns one expense from the
 * fixed costs pocket, or two when the pocket holds less than the amount: what it holds, from
 * the pocket, and the rest from the free balance. Parts of 0 are left out.
 */
export function fixedCostPayment(
  fixed: FixedExpense,
  fixedPocketId: number,
  fixedPocketBalanceCents: number,
  date: string,
): MovementDraft[] {
  throw new Error('Not implemented');
}

export interface PlanCheck {
  /** Fixed costs as a % of the last salary, rounded to a whole number for display. */
  fixedPercent: number;
  /** The highest whole savings % that still fits: fixed costs + savings ≤ 100 %. */
  maxSavingsPercent: number;
  /** Whether `savingsPercent` may be saved. */
  ok: boolean;
}

/**
 * R23: checks a plan against the **last recorded salary**. `null` when there is no salary yet,
 * so nothing can be checked.
 */
export function checkPlan(
  lastSalaryCents: number | null,
  fixedCostsCents: number,
  savingsPercent: number,
): PlanCheck | null {
  throw new Error('Not implemented');
}
