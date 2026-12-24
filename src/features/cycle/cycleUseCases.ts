/**
 * The automatic part of the cycle: paying the fixed costs that are due, and deciding where each
 * payment takes its money from. `movements/` and `plan/` also use it.
 *
 * A payment (`fixed_payments`) is a fact. Its movements are a consequence, written only by
 * `settle`, so the result never depends on the order in which things were recorded (D2).
 */
import { listCycles } from '@/data/cycles';
import type { Db } from '@/data/db';
import { getFixedExpense, listFixedExpenses, updateFixedExpense } from '@/data/fixedExpenses';
import {
  getFixedPayment,
  insertFixedPayment,
  listFixedPayments,
  updateFixedPayment,
  type FixedPaymentChanges,
} from '@/data/fixedPayments';
import { deleteMovement, insertMovement, listMovements } from '@/data/movements';
import { getFixedPocket } from '@/data/pockets';
import { getSettings } from '@/data/settings';
import { inTransaction } from '@/data/transaction';
import { EARLIEST_DATE } from '@/domain/dates';
import {
  duePayments,
  isReserve,
  paymentExpense,
  paymentMovements,
  settlePayments,
} from '@/domain/fixedPayments';
import { balanceEffect, isInPreviousCycle, validateMovement } from '@/domain/movementRules';
import type { FixedPayment, IsoDate, Movement, MovementDraft } from '@/domain/types';

import type { Preview } from '../shared/preview';
import { today } from '../shared/today';

export type PaymentChanges = FixedPaymentChanges;

export interface PaymentWithName extends FixedPayment {
  /** The name of its fixed cost. */
  name: string;
}

/** R5, R17: records every payment due, each on its date. Returns how many it recorded. */
export function payDueFixedCosts(db: Db, date: IsoDate): Promise<number> {
  return inTransaction(db, async () => {
    const recorded = await payDueInTransaction(db, date);
    if (recorded > 0) await settle(db);
    return recorded;
  });
}

/** The due dates of a fixed cost that already have a payment, deleted ones included. */
export function paidDates(payments: readonly FixedPayment[], fixedExpenseId: number): Set<IsoDate> {
  return new Set(payments.filter((p) => p.fixedExpenseId === fixedExpenseId).map((p) => p.dueDate));
}

/** For use cases that already have a transaction. They call `settle` afterwards. */
export async function payDueInTransaction(db: Db, date: IsoDate): Promise<number> {
  const payments = await listFixedPayments(db);
  let recorded = 0;
  for (const fixed of await listFixedExpenses(db)) {
    const { dates, nextDate } = duePayments(fixed, date, paidDates(payments, fixed.id));
    if (nextDate === fixed.nextDate) continue;
    for (const dueDate of dates) {
      await insertFixedPayment(db, {
        fixedExpenseId: fixed.id,
        dueDate,
        date: dueDate,
        plannedCents: fixed.amountCents,
        amountCents: fixed.amountCents,
        category: fixed.category,
        note: null,
      });
    }
    recorded += dates.length;
    await updateFixedExpense(db, fixed.id, { ...fixed, nextDate });
  }
  return recorded;
}

/**
 * Decides again where every payment takes its money from, and rewrites the movements of those
 * that changed (D2, D3). Must run inside the transaction of the change that made it necessary.
 */
export async function settle(db: Db): Promise<void> {
  const pocket = await getFixedPocket(db);
  const payments = await listFixedPayments(db);
  const movements = await listMovements(db);
  const reserves = movements.filter(isReserve);

  const stored = new Map<number, Movement[]>();
  for (const movement of movements) {
    if (movement.fixedPaymentId === null) continue;
    const parts = stored.get(movement.fixedPaymentId) ?? [];
    stored.set(movement.fixedPaymentId, [...parts, movement]);
  }

  const byId = new Map(payments.map((payment) => [payment.id, payment]));
  for (const allocation of settlePayments(reserves, payments)) {
    const payment = byId.get(allocation.paymentId)!;
    const wanted = paymentMovements(payment, allocation, pocket.id);
    const current = stored.get(payment.id) ?? [];
    if (sameMovements(current, wanted)) continue;
    for (const movement of current) await deleteMovement(db, movement.id);
    for (const movement of wanted) await insertMovement(db, movement);
  }
}

function sameMovements(stored: readonly Movement[], wanted: readonly MovementDraft[]): boolean {
  // By id: the order in which they were written.
  const inOrder = [...stored].sort((a, b) => a.id - b.id);
  return (
    inOrder.length === wanted.length &&
    wanted.every((draft, i) =>
      (Object.keys(draft) as (keyof MovementDraft)[]).every(
        (key) => draft[key] === inOrder[i][key],
      ),
    )
  );
}

/** A payment to show or edit; `null` when it does not exist or was deleted. */
export async function findPayment(db: Db, id: number): Promise<PaymentWithName | null> {
  const payment = await getFixedPayment(db, id);
  if (!payment || payment.amountCents === 0) return null;
  const fixed = await getFixedExpense(db, payment.fixedExpenseId);
  return { ...payment, name: fixed!.name };
}

/** R18: nothing is dated before it. */
async function firstDate(db: Db): Promise<IsoDate> {
  return (await getSettings(db)).startDate ?? EARLIEST_DATE;
}

async function requirePayment(db: Db, id: number): Promise<FixedPayment> {
  const found = await findPayment(db, id);
  if (!found) throw new Error('This payment no longer exists.');
  return found;
}

/** What changes if the payment is edited, or deleted (`changes` = `null`). Writes nothing. */
export async function previewPayment(
  db: Db,
  id: number,
  changes: PaymentChanges | null,
): Promise<Preview> {
  const before = await requirePayment(db, id);
  const after = changes && { ...before, ...changes };
  const cycles = await listCycles(db);
  const startDate = await firstDate(db);
  return {
    previousCycle: [before, after].some((p) => p !== null && isInPreviousCycle(p.date, cycles)),
    effectCents: balanceEffect(paymentExpense(before), after && paymentExpense(after), startDate),
    deletesCycle: false,
  };
}

/** R17: corrects one payment. The plan does not change. */
export function editPayment(db: Db, id: number, changes: PaymentChanges): Promise<void> {
  return inTransaction(db, async () => {
    const before = await requirePayment(db, id);
    const { date, amountCents, category } = changes;
    const after = { date, amountCents, category, note: changes.note?.trim() || null };
    const expense = paymentExpense({ ...before, ...after });
    const wrong = Object.keys(validateMovement(expense, today(), await firstDate(db)));
    if (wrong.length > 0) throw new Error(`Invalid payment: ${wrong.join(', ')}`);
    await updateFixedPayment(db, id, after);
    await settle(db);
  });
}

/** R17: its row stays with an amount of 0, so that it is never recorded again. */
export function removePayment(db: Db, id: number): Promise<void> {
  return inTransaction(db, async () => {
    const before = await requirePayment(db, id);
    await updateFixedPayment(db, id, { ...before, amountCents: 0 });
    await settle(db);
  });
}
