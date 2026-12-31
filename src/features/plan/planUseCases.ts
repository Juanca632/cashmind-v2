/**
 * What the plan screens can do. Each use case reads and writes through `data/`, asks `domain/`
 * for every money result, and calculates nothing itself. Nothing here changes a cycle or its goal
 * (R19); a change to a fixed cost only adjusts the money set aside for it (R17).
 */
import { listCycles } from '@/data/cycles';
import type { Db } from '@/data/db';
import {
  getFixedExpense,
  insertFixedExpense,
  listFixedExpenses,
  updateFixedExpense,
} from '@/data/fixedExpenses';
import { listFixedPayments } from '@/data/fixedPayments';
import { deleteMovement, insertMovement, listMovements, updateMovement } from '@/data/movements';
import { insertPlanVersion, listPlanVersions } from '@/data/planVersions';
import { getFixedPocket } from '@/data/pockets';
import { inTransaction } from '@/data/transaction';
import { pocketBalance } from '@/domain/balances';
import {
  checkPlan,
  fixedCostsReserve,
  reserveFor,
  salaryCoversFixedCosts,
  type PlanCheck,
} from '@/domain/cycles';
import {
  dueTotal,
  duePayments,
  isReserve,
  paymentDayFor,
  unusedReserves,
  paidDates,
} from '@/domain/fixedPayments';
import { currentCycle } from '@/domain/movementRules';
import {
  lastSalary,
  parsePercent,
  planSplit,
  validateFixedCost,
  type PlanSplit,
} from '@/domain/planRules';
import type { FixedExpense, IsoDate } from '@/domain/types';

import { payDueInTransaction, settle } from '../cycle/cycleUseCases';
import { balanceStart } from '../movements/movementUseCases';
import { today } from '../shared/today';

export interface Plan {
  /** Active only, soonest payment first. */
  fixedCosts: FixedExpense[];
  /** One payment of each fixed cost (R17). */
  totalCents: number;
  /** `null` until the first one is saved. */
  savingsPercent: number | null;
  /** R23. `null` without a recorded salary. */
  check: PlanCheck | null;
  /** Where my last salary goes with this plan. `null` without a recorded salary. */
  split: PlanSplit | null;
  /** R24. `true` without a recorded salary: there is nothing to warn about. */
  salaryCoversFixedCosts: boolean;
  /** R19: the goal that a new % does not change. `null` without a current cycle. */
  currentGoalCents: number | null;
  /** R4: what is set aside now for the fixed costs. */
  setAsideCents: number;
}

export type FixedCostInput = Omit<FixedExpense, 'id' | 'active' | 'paymentDay'>;

export type SaveResult = { saved: true } | { saved: false; maxSavingsPercent: number };

export async function loadPlan(db: Db): Promise<Plan> {
  const fixedCosts = (await listFixedExpenses(db)).filter((f) => f.active);
  const totalCents = fixedCostsReserve(fixedCosts);
  const savingsPercent = (await listPlanVersions(db)).at(-1)?.savingsPercent ?? null;
  const movements = await listMovements(db);
  const salaryCents = lastSalary(movements)?.amountCents ?? null;
  const startDate = await balanceStart(db);
  return {
    fixedCosts,
    totalCents,
    savingsPercent,
    // Without a plan, a salary opens its cycle with 0 %.
    check: checkPlan(salaryCents, totalCents, savingsPercent ?? 0),
    split: planSplit(salaryCents, totalCents, savingsPercent ?? 0),
    salaryCoversFixedCosts: salaryCents === null || salaryCoversFixedCosts(salaryCents, totalCents),
    currentGoalCents: currentCycle(await listCycles(db))?.goalCents ?? null,
    setAsideCents: pocketBalance(movements, (await getFixedPocket(db)).id, startDate),
  };
}

/** The form already shows these errors; this stops a screen bug from saving bad data. */
async function assertValid(db: Db, input: FixedCostInput): Promise<void> {
  const fields = Object.keys(validateFixedCost(input, await balanceStart(db)));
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

/**
 * What I chose in the form. `shownDate` is the next date the form opened with: if I did not
 * change it, the stored one counts, because a payment may have moved it in the meantime.
 */
function chosenPlan(
  input: FixedCostInput,
  before: FixedExpense,
  shownDate?: IsoDate,
): FixedCostInput & Pick<FixedExpense, 'paymentDay'> {
  const nextDate = input.nextDate === shownDate ? before.nextDate : input.nextDate;
  const chosen = { ...input, name: input.name.trim(), nextDate };
  return { ...chosen, paymentDay: paymentDayFor(chosen, before) };
}

/**
 * FR-016: the payments that saving this fixed cost will record at once, because its next date is
 * already due. `id` is `null` for a new one. Writes nothing.
 */
export async function previewDue(
  db: Db,
  id: number | null,
  input: FixedCostInput,
  shownDate?: IsoDate,
): Promise<{ count: number; totalCents: number }> {
  await assertValid(db, input);
  const chosen =
    id === null
      ? { ...input, paymentDay: paymentDayFor(input, null) }
      : chosenPlan(input, await requireFixedCost(db, id), shownDate);
  const paid = id === null ? undefined : paidDates(await listFixedPayments(db), id);
  const { dates } = duePayments({ ...chosen, active: true }, today(), paid);
  return { count: dates.length, totalCents: dueTotal(input.amountCents, dates) };
}

/** R17: during a cycle, one payment is set aside at once. */
export async function addFixedCost(db: Db, input: FixedCostInput): Promise<void> {
  await inTransaction(db, async () => {
    await assertValid(db, input);
    const added = await insertFixedExpense(db, {
      ...input,
      name: input.name.trim(),
      paymentDay: paymentDayFor(input, null),
      active: true,
    });
    const cycle = currentCycle(await listCycles(db));
    if (cycle) {
      const reserve = reserveFor(added, cycle.startDate, (await getFixedPocket(db)).id);
      await insertMovement(db, { ...reserve, cycleId: cycle.id });
    }
    await payDueInTransaction(db, today());
    await settle(db);
  });
}

export async function editFixedCost(
  db: Db,
  id: number,
  input: FixedCostInput,
  shownDate?: IsoDate,
): Promise<void> {
  await inTransaction(db, async () => {
    await assertValid(db, input);
    const before = await requireFixedCost(db, id);
    const after: FixedExpense = { ...before, ...chosenPlan(input, before, shownDate) };
    await updateFixedExpense(db, id, after);
    await adjustReserves(db, after);
    await payDueInTransaction(db, today());
    await settle(db);
  });
}

/** The row is kept for history. */
export async function cancelFixedCost(db: Db, id: number): Promise<void> {
  await inTransaction(db, async () => {
    const cancelled = { ...(await requireFixedCost(db, id)), active: false };
    await updateFixedExpense(db, id, cancelled);
    await adjustReserves(db, cancelled);
    await settle(db);
  });
}

/**
 * R17: what is set aside for a fixed cost and not used yet follows the plan: its new amount, or
 * back to the free balance if it is cancelled. A cycle from before F3 has nothing to adjust.
 */
async function adjustReserves(db: Db, fixed: FixedExpense): Promise<void> {
  const reserves = (await listMovements(db)).filter(isReserve);
  for (const reserve of unusedReserves(reserves, await listFixedPayments(db))) {
    if (reserve.fixedExpenseId !== fixed.id) continue;
    if (!fixed.active) await deleteMovement(db, reserve.id);
    else await updateMovement(db, reserve.id, { ...reserve, amountCents: fixed.amountCents });
  }
}

/**
 * R23: checks the limit against what is stored now and saves, in one transaction. A new % adds a
 * version, which the next salary uses (R19); the same % again adds nothing.
 */
export async function saveSavingsPercent(db: Db, percent: number): Promise<SaveResult> {
  if (parsePercent(String(percent)) === null) throw new Error('Invalid savings %');
  let result: SaveResult = { saved: true };
  await inTransaction(db, async () => {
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
