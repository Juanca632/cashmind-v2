/**
 * The payments of the next days (R16, R17, R29). They only inform: nothing here moves money.
 * All amounts are integer cents.
 */
import { addDays, daysBetween } from './dates';
import { duePayments, paidDates } from './fixedPayments';
import type { PocketSummary } from './savings';
import type { FixedExpense, FixedPayment, IsoDate } from './types';

/** R29: how far the list looks, the last day included. */
export const UPCOMING_DAYS = 14;

export interface UpcomingPayment {
  source: 'fixed' | 'budget';
  /** Of the fixed cost, or of the budget (a pocket). */
  id: number;
  name: string;
  date: IsoDate;
  /** Of a fixed cost, the amount in the plan. Of a budget, what it holds. */
  amountCents: number;
  /** Its date is before today, today, or later. Only a budget can be `overdue` or for `today`. */
  status: 'overdue' | 'today' | 'upcoming';
}

export interface UpcomingInput {
  /** In any order, cancelled ones (`active: false`) included. */
  fixedExpenses: readonly FixedExpense[];
  /** The payments already recorded. An amount of 0 is a deleted one: it is not paid again. */
  fixedPayments: readonly FixedPayment[];
  /** The open budgets with what each one holds, in any order (see `budgetsSummary`). */
  budgets: readonly PocketSummary[];
  today: IsoDate;
}

/** R29: whether the date of a budget has passed, and how many days are left (below 0 if so). */
export function dueStatus(
  date: IsoDate,
  today: IsoDate,
): { status: UpcomingPayment['status']; days: number } {
  const days = daysBetween(today, date);
  return { status: days < 0 ? 'overdue' : days === 0 ? 'today' : 'upcoming', days };
}

/**
 * R29: what I have to pay up to `UPCOMING_DAYS` days after today, by date; on the same day, fixed
 * costs first, and then by id (the order in which I created them).
 * - Fixed costs: the payments after today, without those whose due date is already recorded.
 * - Budgets: those with a date (`pocket.dueDate`), however old it is.
 */
export function upcomingPayments({
  fixedExpenses,
  fixedPayments,
  budgets,
  today,
}: UpcomingInput): UpcomingPayment[] {
  const lastDay = addDays(today, UPCOMING_DAYS);
  const payments: UpcomingPayment[] = [];

  for (const fixed of [...fixedExpenses].sort((a, b) => a.id - b.id)) {
    const { id, name, amountCents } = fixed;
    // The same function that will pay them, asked about the last day.
    for (const date of duePayments(fixed, lastDay, paidDates(fixedPayments, id)).dates) {
      if (date <= today) continue;
      payments.push({ source: 'fixed', id, name, date, amountCents, status: 'upcoming' });
    }
  }

  for (const { pocket, balanceCents } of [...budgets].sort((a, b) => a.pocket.id - b.pocket.id)) {
    const { id, name, dueDate: date } = pocket;
    if (date === null || date > lastDay) continue;
    const { status } = dueStatus(date, today);
    payments.push({ source: 'budget', id, name, date, amountCents: balanceCents, status });
  }

  // The sort is stable: on the same day, the order above stays.
  return payments.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}
