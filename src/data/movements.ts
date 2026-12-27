import type { IsoDate, Movement } from '@/domain/types';

import type { Db } from './db';

/** Everything but the id; the optional links default to `null`. */
export type MovementInput = Pick<Movement, 'date' | 'kind' | 'amountCents'> &
  Partial<Omit<Movement, 'id' | 'date' | 'kind' | 'amountCents'>>;

const SELECT = `
  SELECT id, date, kind, amount_cents AS amountCents, from_pocket_id AS fromPocketId,
         to_pocket_id AS toPocketId, category, note, fixed_expense_id AS fixedExpenseId,
         fixed_payment_id AS fixedPaymentId, budget_id AS budgetId, cycle_id AS cycleId
  FROM movements`;

function values(m: MovementInput) {
  return [
    m.date,
    m.kind,
    m.amountCents,
    m.fromPocketId ?? null,
    m.toPocketId ?? null,
    m.category ?? null,
    m.note ?? null,
    m.fixedExpenseId ?? null,
    m.fixedPaymentId ?? null,
    m.budgetId ?? null,
    m.cycleId ?? null,
  ];
}

export async function insertMovement(db: Db, movement: MovementInput): Promise<Movement> {
  const { lastInsertRowId } = await db.runAsync(
    `INSERT INTO movements (date, kind, amount_cents, from_pocket_id, to_pocket_id, category,
                            note, fixed_expense_id, fixed_payment_id, budget_id, cycle_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ...values(movement),
  );
  return (await getMovement(db, lastInsertRowId))!;
}

/** Replaces every field of the movement. */
export async function updateMovement(db: Db, id: number, movement: MovementInput): Promise<void> {
  await db.runAsync(
    `UPDATE movements
     SET date = ?, kind = ?, amount_cents = ?, from_pocket_id = ?, to_pocket_id = ?,
         category = ?, note = ?, fixed_expense_id = ?, fixed_payment_id = ?,
         budget_id = ?, cycle_id = ?
     WHERE id = ?`,
    ...values(movement),
    id,
  );
}

/** Deleting a salary also deletes its cycle and the movements that cycle created (D2). */
export async function deleteMovement(db: Db, id: number): Promise<void> {
  await db.runAsync('DELETE FROM movements WHERE id = ?', id);
}

export function getMovement(db: Db, id: number): Promise<Movement | null> {
  return db.getFirstAsync<Movement>(`${SELECT} WHERE id = ?`, id);
}

/** Movements by date (oldest first), optionally within `[from, to]` inclusive. */
export function listMovements(
  db: Db,
  range: { from?: IsoDate; to?: IsoDate } = {},
): Promise<Movement[]> {
  return db.getAllAsync<Movement>(
    `${SELECT}
     WHERE (? IS NULL OR date >= ?) AND (? IS NULL OR date <= ?)
     ORDER BY date, id`,
    range.from ?? null,
    range.from ?? null,
    range.to ?? null,
    range.to ?? null,
  );
}
