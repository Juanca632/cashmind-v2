import type { FixedPayment } from '@/domain/types';

import type { Db } from './db';

export type FixedPaymentInput = Omit<FixedPayment, 'id'>;
/** What can be corrected. The fixed cost, the due date and the planned amount never change. */
export type FixedPaymentChanges = Pick<FixedPayment, 'date' | 'amountCents' | 'category' | 'note'>;

const SELECT = `
  SELECT id, fixed_expense_id AS fixedExpenseId, due_date AS dueDate, date,
         planned_cents AS plannedCents, amount_cents AS amountCents, category, note
  FROM fixed_payments`;

/** Fails if that fixed cost already has a payment with that due date (R17). */
export async function insertFixedPayment(
  db: Db,
  payment: FixedPaymentInput,
): Promise<FixedPayment> {
  const { lastInsertRowId } = await db.runAsync(
    `INSERT INTO fixed_payments (fixed_expense_id, due_date, date, planned_cents, amount_cents,
                                 category, note)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    payment.fixedExpenseId,
    payment.dueDate,
    payment.date,
    payment.plannedCents,
    payment.amountCents,
    payment.category,
    payment.note,
  );
  return (await getFixedPayment(db, lastInsertRowId))!;
}

export async function updateFixedPayment(
  db: Db,
  id: number,
  changes: FixedPaymentChanges,
): Promise<void> {
  await db.runAsync(
    'UPDATE fixed_payments SET date = ?, amount_cents = ?, category = ?, note = ? WHERE id = ?',
    changes.date,
    changes.amountCents,
    changes.category,
    changes.note,
    id,
  );
}

export function getFixedPayment(db: Db, id: number): Promise<FixedPayment | null> {
  return db.getFirstAsync<FixedPayment>(`${SELECT} WHERE id = ?`, id);
}

/** All payments, deleted ones (amount 0) included, by due date. */
export function listFixedPayments(db: Db): Promise<FixedPayment[]> {
  return db.getAllAsync<FixedPayment>(`${SELECT} ORDER BY due_date, id`);
}
