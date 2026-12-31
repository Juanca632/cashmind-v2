/**
 * The automatic payments of the fixed costs: when they are due (R17) and where each one takes
 * its money from (R5, R17, D2, D3). All amounts are integer cents.
 */
import { addDays, addOneMonth } from './dates';
import type {
  FixedExpense,
  FixedPayment,
  Frequency,
  IsoDate,
  Movement,
  MovementDraft,
} from './types';

/**
 * R17: the payment after `date`. Every 4 weeks: 28 days later. Monthly: the next month, on
 * `paymentDay` or on that month's last day when it is shorter.
 */
export function nextPaymentDate(date: IsoDate, frequency: Frequency, paymentDay: number): IsoDate {
  if (frequency === 'every_4_weeks') return addDays(date, 28);
  // From the 1st, the next month is never skipped or cut short.
  const firstOfNextMonth = addOneMonth(`${date.slice(0, 7)}-01`);
  const lastOfNextMonth = addDays(addOneMonth(firstOfNextMonth), -1);
  const wanted = `${firstOfNextMonth.slice(0, 7)}-${String(paymentDay).padStart(2, '0')}`;
  return wanted < lastOfNextMonth ? wanted : lastOfNextMonth;
}

/**
 * R17: the day of the month of a new or edited fixed cost. It comes from the date I choose; an
 * edit that keeps the date and the frequency keeps the day, which is not visible in a short month.
 */
export function paymentDayFor(
  chosen: Pick<FixedExpense, 'nextDate' | 'frequency'>,
  before: Pick<FixedExpense, 'nextDate' | 'frequency' | 'paymentDay'> | null,
): number {
  return before?.nextDate === chosen.nextDate && before.frequency === chosen.frequency
    ? before.paymentDay
    : Number(chosen.nextDate.slice(8));
}

/** The due dates of a fixed cost that already have a payment, deleted ones included. */
export function paidDates(payments: readonly FixedPayment[], fixedExpenseId: number): Set<IsoDate> {
  return new Set(payments.filter((p) => p.fixedExpenseId === fixedExpenseId).map((p) => p.dueDate));
}

export interface DuePayments {
  /** Every date due up to today and not paid yet, today included, oldest first. */
  dates: IsoDate[];
  /** The first payment date after today. */
  nextDate: IsoDate;
}

/**
 * R17: what a fixed cost owes today. A cancelled one owes nothing and keeps its next date.
 * `paid` has the due dates that already have a payment, deleted ones included: they are never
 * paid again, even if I move the next date back.
 */
export function duePayments(
  fixed: Pick<FixedExpense, 'nextDate' | 'frequency' | 'paymentDay' | 'active'>,
  today: IsoDate,
  paid: ReadonlySet<IsoDate> = new Set(),
): DuePayments {
  const dates: IsoDate[] = [];
  let nextDate = fixed.nextDate;
  while (fixed.active && nextDate <= today) {
    if (!paid.has(nextDate)) dates.push(nextDate);
    nextDate = nextPaymentDate(nextDate, fixed.frequency, fixed.paymentDay);
  }
  return { dates, nextDate };
}

/** R4: money set aside for one payment of one fixed cost. */
export type Reserve = Pick<Movement, 'id' | 'date' | 'amountCents' | 'fixedExpenseId'>;

/** Whether a movement is money set aside: only a cycle creates it (R4). */
export function isReserve(movement: Movement): boolean {
  return movement.cycleId !== null;
}

/** D3: where a payment takes its money from. */
export interface PaymentSplit {
  /** Paid with money set aside. */
  fromPocketCents: number;
  /** Paid from the free balance. */
  fromFreeCents: number;
  /** Set aside for this payment and not needed: it goes back to the free balance. */
  releasedCents: number;
}

/** D3: the money set aside pays first, and the free balance pays what is missing. */
export function splitPayment(amountCents: number, setAsideCents: number): PaymentSplit {
  const fromPocketCents = Math.min(amountCents, setAsideCents);
  return {
    fromPocketCents,
    fromFreeCents: amountCents - fromPocketCents,
    releasedCents: setAsideCents - fromPocketCents,
  };
}

export interface Allocation extends PaymentSplit {
  paymentId: number;
  /** The money set aside that this payment used, or `null` if there was none for it. */
  reserveId: number | null;
}

/**
 * R5, R17, D2, D3: where each payment takes its money from. Payments go by `date`, then by due
 * date and then by id. Each one uses the oldest reserve of its own fixed cost that is not later
 * than it and that no earlier payment used. The order of the lists does not matter.
 *
 * - The payment's `amountCents` comes out of that reserve, and what is left of it is released.
 * - Anything above the reserve comes from the free balance.
 *
 * Always: fromPocket + fromFree = `amountCents`, and the pocket is never below 0.
 */
export function settlePayments(
  reserves: readonly Reserve[],
  payments: readonly FixedPayment[],
): Allocation[] {
  const unused = [...reserves].sort((a, b) => compare(a.date, b.date) || a.id - b.id);
  const inOrder = [...payments].sort(
    (a, b) => compare(a.date, b.date) || compare(a.dueDate, b.dueDate) || a.id - b.id,
  );
  return inOrder.map((payment) => {
    const index = unused.findIndex(
      (r) => r.fixedExpenseId === payment.fixedExpenseId && r.date <= payment.date,
    );
    const reserve = index === -1 ? null : unused.splice(index, 1)[0];
    return {
      paymentId: payment.id,
      reserveId: reserve?.id ?? null,
      ...splitPayment(payment.amountCents, reserve?.amountCents ?? 0),
    };
  });
}

/** R17: the money set aside that no payment used: it follows the plan if the plan changes. */
export function unusedReserves<R extends Reserve>(
  reserves: readonly R[],
  payments: readonly FixedPayment[],
): R[] {
  const used = new Set(settlePayments(reserves, payments).map((a) => a.reserveId));
  return reserves.filter((r) => !used.has(r.id));
}

/** The payment as one expense with its full amount, to show it and to measure its effect. */
export function paymentExpense(payment: FixedPayment): Movement {
  return {
    id: payment.id,
    date: payment.date,
    kind: 'expense',
    amountCents: payment.amountCents,
    fromPocketId: null,
    toPocketId: null,
    category: payment.category,
    note: payment.note,
    fixedExpenseId: payment.fixedExpenseId,
    fixedPaymentId: payment.id,
    budgetId: null,
    cycleId: null,
  };
}

/**
 * D3: the movements of a payment. `expense` is the whole payment, and every part keeps its date
 * and links. In this order, leaving out the parts of 0:
 * 1. an expense from the pocket (`fromPocketCents`);
 * 2. an expense from the free balance (`fromFreeCents`);
 * 3. a transfer from the pocket to the free balance (`releasedCents`), without category or note.
 */
export function splitMovements(
  expense: MovementDraft,
  { fromPocketCents, fromFreeCents, releasedCents }: PaymentSplit,
  pocketId: number,
): MovementDraft[] {
  const parts: MovementDraft[] = [
    { ...expense, amountCents: fromPocketCents, fromPocketId: pocketId },
    { ...expense, amountCents: fromFreeCents },
    {
      ...expense,
      kind: 'transfer',
      amountCents: releasedCents,
      fromPocketId: pocketId,
      category: null,
      note: null,
    },
  ];
  return parts.filter((part) => part.amountCents > 0);
}

/** R17, D3: the movements of a payment of a fixed cost, linked to both. */
export function paymentMovements(
  payment: FixedPayment,
  allocation: Allocation,
  fixedPocketId: number,
): MovementDraft[] {
  const { id: _id, cycleId: _cycleId, ...expense } = paymentExpense(payment);
  return splitMovements(expense, allocation, fixedPocketId);
}

/** The total of paying the same amount on each date. */
export function dueTotal(amountCents: number, dates: readonly IsoDate[]): number {
  return amountCents * dates.length;
}

function compare(a: IsoDate, b: IsoDate): number {
  return a < b ? -1 : a > b ? 1 : 0;
}
