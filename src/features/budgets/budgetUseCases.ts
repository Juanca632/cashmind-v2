/**
 * What the budget screens can do (R16). A payment is stored as its movements: correcting it
 * writes them again. Only use cases open transactions, never repositories.
 */
import { listCycles } from '@/data/cycles';
import type { Db } from '@/data/db';
import { deleteMovement, insertMovement, listMovements, updateMovement } from '@/data/movements';
import {
  closePocket,
  getPocket,
  insertPocket,
  listPockets,
  renamePocket,
  reopenPocket,
  setPocketDueDate,
} from '@/data/pockets';
import { inTransaction } from '@/data/transaction';
import { freeBalance, pocketBalance } from '@/domain/balances';
import {
  budgetPaymentEffect,
  budgetPaymentMovements,
  budgetPayments,
  budgetsSummary,
  checkBudget,
  maxBudgetCents,
  NEW_BUDGET,
  setAsideCents,
  setAsideDraft,
  type BudgetErrors,
  type BudgetFields,
  type BudgetPayment,
  type BudgetPaymentDraft,
  type BudgetsSummary,
  type CurrentBudget,
} from '@/domain/budgets';
import { isInPreviousCycle } from '@/domain/movementRules';
import { closingMove } from '@/domain/savings';
import type { MovementDraft, Pocket } from '@/domain/types';

import { assertValid, balanceStart, cleanNote } from '../movements/movementUseCases';
import type { Preview } from '../shared/preview';
import { today } from '../shared/today';

export interface BudgetData {
  budget: Pocket;
  /** What it holds. */
  amountCents: number;
}

/** Why a budget was not saved. */
export interface BudgetProblem extends BudgetErrors {
  /** The most that it can hold. */
  maxCents: number;
}

export type BudgetPaymentChanges = Omit<BudgetPaymentDraft, 'budgetId'>;

export interface BudgetPaymentData {
  budget: Pocket;
  payment: BudgetPayment;
  /** What the budget held before the payment. */
  setAsideCents: number;
}

export async function loadBudgets(db: Db): Promise<BudgetsSummary> {
  return budgetsSummary(await listPockets(db), await listMovements(db), await balanceStart(db));
}

/** An open budget; `null` when it does not exist, or was paid or cancelled. */
export async function loadBudget(db: Db, id: number): Promise<BudgetData | null> {
  const budget = await getPocket(db, id);
  if (budget?.type !== 'budget' || budget.closedAt !== null) return null;
  return {
    budget,
    amountCents: pocketBalance(await listMovements(db), id, await balanceStart(db)),
  };
}

async function requireBudget(db: Db, id: number): Promise<BudgetData> {
  const found = await loadBudget(db, id);
  if (!found) throw new Error('This budget is not open.');
  return found;
}

/** What the form of a budget shows before typing. */
export async function loadFreeBalance(db: Db): Promise<{ freeCents: number }> {
  return { freeCents: freeBalance(await listMovements(db), await balanceStart(db)) };
}

async function findProblem(
  db: Db,
  fields: BudgetFields,
  current: CurrentBudget,
): Promise<BudgetProblem | null> {
  const { freeCents } = await loadFreeBalance(db);
  const errors = checkBudget(fields, freeCents, current, today());
  return errors && { ...errors, maxCents: maxBudgetCents(freeCents, current.amountCents) };
}

/** Sets the money aside, or returns what is wrong (FR-001, FR-005). */
export function createBudget(db: Db, fields: BudgetFields): Promise<BudgetProblem | null> {
  return inTransaction(db, async () => {
    const problem = await findProblem(db, fields, NEW_BUDGET);
    if (problem) return problem;
    const createdAt = new Date().toISOString();
    const { id } = await insertPocket(db, { name: fields.name.trim(), type: 'budget', createdAt });
    await setPocketDueDate(db, id, fields.dueDate);
    const draft = setAsideDraft(id, fields.amountCents!, today());
    // With the phone's date before the start date, the money would not count.
    await assertValid(db, draft);
    await insertMovement(db, draft);
    return null;
  });
}

/** Changes the name, the amount and the date of an open budget, or returns what is wrong (FR-004). */
export function changeBudget(
  db: Db,
  id: number,
  fields: BudgetFields,
): Promise<BudgetProblem | null> {
  return inTransaction(db, async () => {
    const { budget, amountCents } = await requireBudget(db, id);
    const problem = await findProblem(db, fields, { amountCents, dueDate: budget.dueDate });
    if (problem) return problem;
    await renamePocket(db, id, fields.name.trim());
    await setPocketDueDate(db, id, fields.dueDate);
    const setAside = (await listMovements(db)).find((m) => m.toPocketId === id)!;
    await updateMovement(db, setAside.id, { ...setAside, amountCents: fields.amountCents! });
    return null;
  });
}

/** R16: everything goes back to the free balance, dated today, and the budget closes (FR-006). */
export function cancelBudget(db: Db, id: number): Promise<void> {
  return inTransaction(db, async () => {
    const { amountCents } = await requireBudget(db, id);
    const move = closingMove(id, amountCents, today());
    if (move) {
      await assertValid(db, move);
      await insertMovement(db, move);
    }
    await closePocket(db, id, new Date().toISOString());
  });
}

/** Checks the payment and writes its movements. Must run inside a transaction. */
async function savePayment(db: Db, payment: BudgetPaymentDraft): Promise<void> {
  const setAside = setAsideCents(await listMovements(db), payment.budgetId, await balanceStart(db));
  await assertValid(db, { ...payment, kind: 'expense' });
  const parts: MovementDraft[] = budgetPaymentMovements(
    { ...payment, note: cleanNote(payment.note) },
    setAside,
  );
  for (const part of parts) await insertMovement(db, part);
}

async function deletePayment(db: Db, id: number): Promise<void> {
  for (const movement of await listMovements(db)) {
    if (movement.budgetId === id) await deleteMovement(db, movement.id);
  }
}

/** R16: records the payment and closes the budget: both, or nothing (FR-008). */
export function payBudget(db: Db, id: number, input: BudgetPaymentChanges): Promise<void> {
  return inTransaction(db, async () => {
    await requireBudget(db, id);
    await savePayment(db, { ...input, budgetId: id });
    await closePocket(db, id, new Date().toISOString());
  });
}

/** The payment of a paid budget; `null` when there is none. */
export async function loadBudgetPayment(db: Db, id: number): Promise<BudgetPaymentData | null> {
  const budget = await getPocket(db, id);
  const movements = await listMovements(db);
  const payment = budgetPayments(movements).find(({ budgetId }) => budgetId === id);
  if (!budget || !payment) return null;
  return {
    budget,
    payment,
    setAsideCents: setAsideCents(movements, id, await balanceStart(db)),
  };
}

async function requirePayment(db: Db, id: number): Promise<BudgetPaymentData> {
  const found = await loadBudgetPayment(db, id);
  if (!found) throw new Error('This payment no longer exists.');
  return found;
}

/** What changes if the payment is edited, or deleted (`changes` = `null`). Writes nothing. */
export async function previewBudgetPayment(
  db: Db,
  id: number,
  changes: BudgetPaymentChanges | null,
): Promise<Preview> {
  const { payment, setAsideCents: setAside } = await requirePayment(db, id);
  const after = changes && { ...changes, budgetId: id };
  const cycles = await listCycles(db);
  return {
    previousCycle: [payment, after].some((p) => p !== null && isInPreviousCycle(p.date, cycles)),
    ...budgetPaymentEffect(payment, after, setAside, await balanceStart(db)),
    deletesCycle: false,
  };
}

/** FR-011: the same result as recording it like this from the start. */
export function editBudgetPayment(
  db: Db,
  id: number,
  changes: BudgetPaymentChanges,
): Promise<void> {
  return inTransaction(db, async () => {
    await requirePayment(db, id);
    await deletePayment(db, id);
    await savePayment(db, { ...changes, budgetId: id });
  });
}

/** FR-012: the budget opens again with all its money. */
export function removeBudgetPayment(db: Db, id: number): Promise<void> {
  return inTransaction(db, async () => {
    await requirePayment(db, id);
    await deletePayment(db, id);
    await reopenPocket(db, id);
  });
}
