/** The rows of the list of movements: what the user did, not how the money was split (D3). */
import { budgetPayments, type BudgetPayment } from './budgets';
import type { FixedPayment, IsoDate, Movement } from './types';

export type ListRow =
  | { type: 'movement'; movement: Movement }
  /** One row per payment, with its full amount, wherever its money came from. */
  | { type: 'payment'; payment: FixedPayment }
  /** R16: the payment of a budget, with its full amount. */
  | { type: 'budgetPayment'; payment: BudgetPayment }
  /** R4: everything a salary set aside, together. */
  | { type: 'setAside'; cycleId: number; date: IsoDate; amountCents: number };

/**
 * The rows, most recent date first.
 * - The movements of a payment (`fixedPaymentId`) become its single row, on the payment's date.
 *   Deleted payments (amount 0) are left out.
 * - The movements of a budget's payment (`budgetId`) become its single row.
 * - The movements created by a cycle (`cycleId`) become one row with their total.
 * - On the same date: payments first, then movements by id (highest first), then money set aside.
 *   A budget's payment goes with the movements, by its lowest id.
 *   Payments go by id, and money set aside by cycle, highest first.
 */
export function movementRows(
  movements: readonly Movement[],
  payments: readonly FixedPayment[],
): ListRow[] {
  const rows: ListRow[] = [
    ...payments
      .filter((payment) => payment.amountCents > 0)
      .map((payment) => ({ type: 'payment', payment }) as const),
    ...budgetPayments(movements).map((payment) => ({ type: 'budgetPayment', payment }) as const),
  ];

  const setAside = new Map<number, Extract<ListRow, { type: 'setAside' }>>();
  for (const movement of movements) {
    const { fixedPaymentId, budgetId, cycleId, date, amountCents } = movement;
    if (fixedPaymentId !== null || budgetId !== null) continue;
    if (cycleId === null) {
      rows.push({ type: 'movement', movement });
      continue;
    }
    const row = setAside.get(cycleId) ?? { type: 'setAside', cycleId, date, amountCents: 0 };
    setAside.set(cycleId, { ...row, amountCents: row.amountCents + amountCents });
  }
  rows.push(...setAside.values());

  return rows.sort((a, b) => {
    const [x, y] = [sortKey(a), sortKey(b)];
    if (x.date !== y.date) return x.date > y.date ? -1 : 1;
    return x.group - y.group || y.id - x.id;
  });
}

/** The date that a row shows. */
export function rowDate(row: ListRow): IsoDate {
  return sortKey(row).date;
}

/** The rows of one day, in the order they came. */
export interface DayRows {
  date: IsoDate;
  rows: ListRow[];
}

/** The rows of `movementRows`, one group per day. */
export function rowsByDay(rows: readonly ListRow[]): DayRows[] {
  const days: DayRows[] = [];
  for (const row of rows) {
    const date = rowDate(row);
    const last = days.at(-1);
    if (last?.date === date) last.rows.push(row);
    else days.push({ date, rows: [row] });
  }
  return days;
}

function sortKey(row: ListRow): { date: IsoDate; group: number; id: number } {
  switch (row.type) {
    case 'payment':
      return { date: row.payment.date, group: 0, id: row.payment.id };
    case 'budgetPayment':
      return { date: row.payment.date, group: 1, id: row.payment.id };
    case 'movement':
      return { date: row.movement.date, group: 1, id: row.movement.id };
    case 'setAside':
      return { date: row.date, group: 2, id: row.cycleId };
  }
}
