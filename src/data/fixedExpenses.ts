import type { FixedExpense } from '@/domain/types';

import type { Db } from './db';

export type FixedExpenseInput = Omit<FixedExpense, 'id'>;

type Row = Omit<FixedExpense, 'active'> & { active: number };

const SELECT = `
  SELECT id, name, amount_cents AS amountCents, frequency, next_date AS nextDate,
         payment_day AS paymentDay, category, active
  FROM fixed_expenses`;

const toFixedExpense = ({ active, ...rest }: Row): FixedExpense => ({
  ...rest,
  active: active === 1,
});

export async function insertFixedExpense(
  db: Db,
  expense: FixedExpenseInput,
): Promise<FixedExpense> {
  const { lastInsertRowId } = await db.runAsync(
    `INSERT INTO fixed_expenses (name, amount_cents, frequency, next_date, payment_day, category, active)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    expense.name,
    expense.amountCents,
    expense.frequency,
    expense.nextDate,
    expense.paymentDay,
    expense.category,
    expense.active ? 1 : 0,
  );
  return toFixedExpense((await db.getFirstAsync<Row>(`${SELECT} WHERE id = ?`, lastInsertRowId))!);
}

/** Replaces every field. Cancelling = `active: false`; rows are kept for history. */
export async function updateFixedExpense(
  db: Db,
  id: number,
  expense: FixedExpenseInput,
): Promise<void> {
  await db.runAsync(
    `UPDATE fixed_expenses
     SET name = ?, amount_cents = ?, frequency = ?, next_date = ?, payment_day = ?,
         category = ?, active = ?
     WHERE id = ?`,
    expense.name,
    expense.amountCents,
    expense.frequency,
    expense.nextDate,
    expense.paymentDay,
    expense.category,
    expense.active ? 1 : 0,
    id,
  );
}

/** Active or cancelled; `null` when it does not exist. */
export async function getFixedExpense(db: Db, id: number): Promise<FixedExpense | null> {
  const row = await db.getFirstAsync<Row>(`${SELECT} WHERE id = ?`, id);
  return row && toFixedExpense(row);
}

/** All fixed expenses, active and cancelled, by next payment date. */
export async function listFixedExpenses(db: Db): Promise<FixedExpense[]> {
  const rows = await db.getAllAsync<Row>(`${SELECT} ORDER BY next_date, id`);
  return rows.map(toFixedExpense);
}
