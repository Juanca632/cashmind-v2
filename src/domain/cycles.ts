/**
 * Cycles: open a cycle from a salary, set aside the fixed costs, the savings goal,
 * pending savings and "Done for this cycle" (R2–R5, R11, R13, R17, R19, R23, R24, R26, D2).
 * All amounts are integer cents.
 */
import { isInCycle } from './dates';
import type { Cycle, CycleRange, FixedExpense, Movement, MovementDraft } from './types';

/**
 * R4, R17: what is set aside when a salary arrives: **one payment of each active fixed cost**,
 * whatever its frequency. Cancelled fixed costs (`active: false`) do not count.
 */
export function fixedCostsReserve(fixedExpenses: readonly FixedExpense[]): number {
  return fixedExpenses.reduce((sum, f) => (f.active ? sum + f.amountCents : sum), 0);
}

/**
 * R3, R13, R24: the cycle's savings goal = `savingsPercent` % of the **salary**, capped at what
 * is left after the fixed costs (never below 0). Other income never changes it (R13).
 * When % × salary is not a whole number of cents, it is rounded **down** to the cent.
 */
export function cycleGoal(
  salaryCents: number,
  savingsPercent: number,
  fixedReservedCents: number,
): number {
  const percentOfSalary = Math.floor((savingsPercent * salaryCents) / 100);
  return Math.min(percentOfSalary, Math.max(0, salaryCents - fixedReservedCents));
}

/** R24: `false` when the salary does not even cover the fixed costs; the app shows a warning. */
export function salaryCoversFixedCosts(salaryCents: number, fixedReservedCents: number): boolean {
  return salaryCents >= fixedReservedCents;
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
  const { salary, savingsPercent, fixedExpenses, fixedPocketId } = input;
  const fixedReservedCents = fixedCostsReserve(fixedExpenses);
  const reserve: MovementDraft | null =
    fixedReservedCents > 0
      ? {
          date: salary.date,
          kind: 'transfer',
          amountCents: fixedReservedCents,
          fromPocketId: null,
          toPocketId: fixedPocketId,
          category: null,
          note: null,
          fixedExpenseId: null,
        }
      : null;
  return {
    cycle: {
      salaryMovementId: salary.id,
      startDate: salary.date,
      savingsPercent,
      goalCents: cycleGoal(salary.amountCents, savingsPercent, fixedReservedCents),
      fixedReservedCents,
      savingsDone: false,
    },
    reserve,
    salaryCoversFixedCosts: salaryCoversFixedCosts(salary.amountCents, fixedReservedCents),
  };
}

/**
 * D2: the salary's amount was edited. The cycle keeps its stored % and reserve;
 * returns the new goal.
 */
export function recalculateGoal(cycle: Cycle, newSalaryCents: number): number {
  return cycleGoal(newSalaryCents, cycle.savingsPercent, cycle.fixedReservedCents);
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
  let net = 0;
  for (const m of movements) {
    // Only transfers count: an opening balance is not saving (R18), an expense is not
    // taking out (R26).
    if (m.kind !== 'transfer' || !isInCycle(m.date, range)) continue;
    if (m.fromPocketId === null && m.toPocketId !== null && savingsPocketIds.has(m.toPocketId)) {
      net += m.amountCents;
    } else if (
      m.toPocketId === null &&
      m.fromPocketId !== null &&
      savingsPocketIds.has(m.fromPocketId)
    ) {
      net -= m.amountCents;
    }
  }
  return Math.max(0, net);
}

/** R11: goal − saved this cycle, never below 0; 0 after "Done for this cycle". */
export function pendingSavings(goalCents: number, savedCents: number, done: boolean): number {
  return done ? 0 : Math.max(0, goalCents - savedCents);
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
  // D3: a negative pocket is inconsistent data; treat it as empty.
  const fromPocket = Math.min(fixed.amountCents, Math.max(0, fixedPocketBalanceCents));
  const fromFree = fixed.amountCents - fromPocket;
  const part = (amountCents: number, fromPocketId: number | null): MovementDraft => ({
    date,
    kind: 'expense',
    amountCents,
    fromPocketId,
    toPocketId: null,
    category: fixed.category,
    note: null,
    fixedExpenseId: fixed.id,
  });
  const parts: MovementDraft[] = [];
  if (fromPocket > 0) parts.push(part(fromPocket, fixedPocketId));
  if (fromFree > 0) parts.push(part(fromFree, null));
  return parts;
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
 * so nothing can be checked (a salary of 0 cents is treated the same: no % can be computed).
 */
export function checkPlan(
  lastSalaryCents: number | null,
  fixedCostsCents: number,
  savingsPercent: number,
): PlanCheck | null {
  if (lastSalaryCents === null || lastSalaryCents <= 0) return null;
  const leftCents = lastSalaryCents - fixedCostsCents;
  // Integer test: savings % + fixed % <= 100 %  <=>  % × salary <= 100 × (salary − fixed).
  const fits = (percent: number) => percent * lastSalaryCents <= 100 * leftCents;
  const maxSavingsPercent = Math.min(
    100,
    Math.max(0, Math.floor((100 * leftCents) / lastSalaryCents)),
  );
  return {
    fixedPercent: Math.round((100 * fixedCostsCents) / lastSalaryCents),
    maxSavingsPercent,
    // 0 % always fits: when the fixed costs alone exceed the salary, nothing can be saved,
    // but the plan can still be saved (R23).
    ok: savingsPercent === 0 || fits(savingsPercent),
  };
}
