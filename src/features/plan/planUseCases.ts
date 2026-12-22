/**
 * What the plan screens can do. Each use case reads and writes through `data/`, asks `domain/`
 * for every money result, and calculates nothing itself. Nothing here touches a cycle (R19).
 */
import { listCycles } from '@/data/cycles';
import type { Db } from '@/data/db';
import {
  getFixedExpense,
  insertFixedExpense,
  listFixedExpenses,
  updateFixedExpense,
} from '@/data/fixedExpenses';
import { listMovements } from '@/data/movements';
import { insertPlanVersion, listPlanVersions } from '@/data/planVersions';
import {
  checkPlan,
  fixedCostsReserve,
  salaryCoversFixedCosts,
  type PlanCheck,
} from '@/domain/cycles';
import { currentCycle } from '@/domain/movementRules';
import { lastSalary, parsePercent, validateFixedCost } from '@/domain/planRules';
import type { FixedExpense } from '@/domain/types';

export interface Plan {
  /** Active only, soonest payment first. */
  fixedCosts: FixedExpense[];
  /** One payment of each fixed cost (R17). */
  totalCents: number;
  /** `null` until the first one is saved. */
  savingsPercent: number | null;
  /** R23. `null` without a recorded salary. */
  check: PlanCheck | null;
  /** R24. `true` without a recorded salary: there is nothing to warn about. */
  salaryCoversFixedCosts: boolean;
  /** R19: the goal that a new % does not change. `null` without a current cycle. */
  currentGoalCents: number | null;
}

export type FixedCostInput = Omit<FixedExpense, 'id' | 'active'>;

export type SaveResult = { saved: true } | { saved: false; maxSavingsPercent: number };

export async function loadPlan(db: Db): Promise<Plan> {
  const fixedCosts = (await listFixedExpenses(db)).filter((f) => f.active);
  const totalCents = fixedCostsReserve(fixedCosts);
  const savingsPercent = (await listPlanVersions(db)).at(-1)?.savingsPercent ?? null;
  const salaryCents = lastSalary(await listMovements(db))?.amountCents ?? null;
  return {
    fixedCosts,
    totalCents,
    savingsPercent,
    // Without a plan, a salary opens its cycle with 0 %.
    check: checkPlan(salaryCents, totalCents, savingsPercent ?? 0),
    salaryCoversFixedCosts: salaryCents === null || salaryCoversFixedCosts(salaryCents, totalCents),
    currentGoalCents: currentCycle(await listCycles(db))?.goalCents ?? null,
  };
}

/** The form already shows these errors; this stops a screen bug from saving bad data. */
function assertValid(input: FixedCostInput): void {
  const fields = Object.keys(validateFixedCost(input));
  if (fields.length > 0) throw new Error(`Invalid fixed cost: ${fields.join(', ')}`);
}

/** An active fixed cost; `null` when it does not exist or is cancelled. */
export async function findFixedCost(db: Db, id: number): Promise<FixedExpense | null> {
  const found = await getFixedExpense(db, id);
  return found?.active ? found : null;
}

async function requireFixedCost(db: Db, id: number): Promise<FixedExpense> {
  const found = await findFixedCost(db, id);
  if (!found) throw new Error('This fixed cost no longer exists.');
  return found;
}

export async function addFixedCost(db: Db, input: FixedCostInput): Promise<void> {
  assertValid(input);
  await insertFixedExpense(db, { ...input, name: input.name.trim(), active: true });
}

export async function editFixedCost(db: Db, id: number, input: FixedCostInput): Promise<void> {
  assertValid(input);
  const { active } = await requireFixedCost(db, id);
  await updateFixedExpense(db, id, { ...input, name: input.name.trim(), active });
}

/** The row is kept for history. */
export async function cancelFixedCost(db: Db, id: number): Promise<void> {
  const found = await requireFixedCost(db, id);
  await updateFixedExpense(db, id, { ...found, active: false });
}

/**
 * R23: checks the limit against what is stored now and saves, in one transaction. A new % adds a
 * version, which the next salary uses (R19); the same % again adds nothing.
 */
export async function saveSavingsPercent(db: Db, percent: number): Promise<SaveResult> {
  if (parsePercent(String(percent)) === null) throw new Error('Invalid savings %');
  let result: SaveResult = { saved: true };
  await db.withTransactionAsync(async () => {
    const plan = await loadPlan(db);
    const salaryCents = lastSalary(await listMovements(db))?.amountCents ?? null;
    const check = checkPlan(salaryCents, plan.totalCents, percent);
    if (check && !check.ok) {
      result = { saved: false, maxSavingsPercent: check.maxSavingsPercent };
    } else if (plan.savingsPercent !== percent) {
      await insertPlanVersion(db, { savingsPercent: percent, createdAt: new Date().toISOString() });
    }
  });
  return result;
}
