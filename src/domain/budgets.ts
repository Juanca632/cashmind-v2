/**
 * Budgets: money set aside for one payment (R16, D3). All amounts are integer cents.
 *
 * A budget is a pocket of type `budget`. One transfer sets its money aside, and one payment or a
 * cancellation closes it. The movements of a payment have the budget's id in `budgetId`.
 */
import { freeBalance, pocketBalance, totalBalance } from './balances';
import { splitMovements, splitPayment } from './fixedPayments';
import type { PocketSummary } from './savings';
import type { Category, IsoDate, Movement, MovementDraft, Pocket } from './types';

/** The only payment of a budget, as I see it: one expense, wherever its money came from. */
export interface BudgetPaymentDraft {
  budgetId: number;
  date: IsoDate;
  /** The full amount, greater than 0. */
  amountCents: number;
  category: Category;
  note: string | null;
}

export interface BudgetPayment extends BudgetPaymentDraft {
  /** The lowest id of its movements. Only to order the lists: it changes when I correct it. */
  id: number;
}

export interface BudgetsSummary {
  open: PocketSummary[];
  /** Everything in the open budgets. */
  totalCents: number;
}

/** R16: the open budgets (no other type), in the order of `pockets`, with what each holds. */
export function budgetsSummary(
  pockets: readonly Pocket[],
  movements: readonly Movement[],
  startDate: IsoDate,
): BudgetsSummary {
  const open = pockets
    .filter(({ type, closedAt }) => type === 'budget' && closedAt === null)
    .map((pocket) => ({ pocket, balanceCents: pocketBalance(movements, pocket.id, startDate) }));
  return { open, totalCents: open.reduce((sum, { balanceCents }) => sum + balanceCents, 0) };
}

/**
 * R16: the most that a budget can hold: what it holds now (`currentCents`, 0 for a new one) plus
 * the free balance. A free balance below 0 adds nothing, and takes nothing away.
 */
export function maxBudgetCents(freeCents: number, currentCents: number): number {
  return currentCents + Math.max(0, freeCents);
}

export interface BudgetFields {
  name: string;
  /** `null` when the typed text is not a valid amount. */
  amountCents: number | null;
  /** The day I expect to pay it: optional. */
  dueDate: IsoDate | null;
}

/** What a budget has before the change. */
export type CurrentBudget = Pick<BudgetPaymentDraft, 'amountCents'> & Pick<Pocket, 'dueDate'>;

/** Before I create it, a budget has nothing. */
export const NEW_BUDGET: CurrentBudget = { amountCents: 0, dueDate: null };

/** One entry per wrong field. */
export interface BudgetErrors {
  name?: 'required';
  /** `too_high`: more than `maxBudgetCents`. */
  amount?: 'invalid' | 'too_high';
  dueDate?: 'past';
}

/**
 * R16: what is wrong with a budget, or `null` when it can be saved.
 * - The name cannot be empty or only spaces. Two budgets can have the same one.
 * - The amount must be a whole number of cents greater than 0, up to `maxBudgetCents`.
 * - The date must be today or later, unless it is the one that the budget already has.
 */
export function checkBudget(
  fields: BudgetFields,
  freeCents: number,
  current: CurrentBudget,
  today: IsoDate,
): BudgetErrors | null {
  const { name, amountCents, dueDate } = fields;
  const errors: BudgetErrors = {};
  if (name.trim() === '') errors.name = 'required';
  if (amountCents === null || !Number.isSafeInteger(amountCents) || amountCents <= 0) {
    errors.amount = 'invalid';
  } else if (amountCents > maxBudgetCents(freeCents, current.amountCents)) {
    errors.amount = 'too_high';
  }
  if (dueDate !== null && dueDate < today && dueDate !== current.dueDate) errors.dueDate = 'past';
  return errors.name || errors.amount || errors.dueDate ? errors : null;
}

/** R16, D3: the transfer from the free balance that sets the money aside. No note, no links. */
export function setAsideDraft(budgetId: number, amountCents: number, date: IsoDate): MovementDraft {
  return {
    date,
    kind: 'transfer',
    amountCents,
    fromPocketId: null,
    toPocketId: budgetId,
    category: null,
    note: null,
    fixedExpenseId: null,
    fixedPaymentId: null,
    budgetId: null,
  };
}

/**
 * R16: what a budget holds without counting its payment (the movements with its `budgetId`): what
 * the payment can use. For an open budget, what it holds.
 */
export function setAsideCents(
  movements: readonly Movement[],
  budgetId: number,
  startDate: IsoDate,
): number {
  const withoutPayment = movements.filter((m) => m.budgetId !== budgetId);
  return pocketBalance(withoutPayment, budgetId, startDate);
}

/** The whole payment as one expense, before it is split. */
function asExpense({ budgetId, date, amountCents, category, note }: BudgetPaymentDraft) {
  return {
    date,
    kind: 'expense',
    amountCents,
    fromPocketId: null,
    toPocketId: null,
    category,
    note,
    fixedExpenseId: null,
    fixedPaymentId: null,
    budgetId,
  } satisfies MovementDraft;
}

/**
 * R16, D3: the movements of a payment, all on its date and with its `budgetId`. `setAside` is
 * what the budget holds before paying, 0 or more. In this order, leaving out the parts of 0:
 * 1. an expense from the budget, up to what it holds;
 * 2. an expense from the free balance, with the rest;
 * 3. a transfer to the free balance with what is left in the budget, without category or note.
 *
 * Both expenses have the category and the note. The budget always ends with 0.
 */
export function budgetPaymentMovements(
  payment: BudgetPaymentDraft,
  setAside: number,
): MovementDraft[] {
  const { amountCents, budgetId } = payment;
  return splitMovements(asExpense(payment), splitPayment(amountCents, setAside), budgetId);
}

/**
 * The payments of all the budgets, read back from their movements (those with a `budgetId`). The
 * order of the result does not matter. The amount is the sum of the expenses. Every payment has at least one expense.
 */
export function budgetPayments(movements: readonly Movement[]): BudgetPayment[] {
  const payments = new Map<number, BudgetPayment>();
  for (const { id, budgetId, category, date, amountCents, note } of movements) {
    // The transfer with what was left has no category: it is not part of what I paid.
    if (budgetId === null || category === null) continue;
    const other = payments.get(budgetId);
    payments.set(budgetId, {
      id: Math.min(id, other?.id ?? id),
      budgetId,
      date,
      amountCents: amountCents + (other?.amountCents ?? 0),
      category,
      note,
    });
  }
  return [...payments.values()];
}

/** The payment as one expense from its budget with its full amount, to show it. */
export function budgetPaymentExpense(payment: BudgetPayment): Movement {
  return {
    ...asExpense(payment),
    id: payment.id,
    fromPocketId: payment.budgetId,
    cycleId: null,
  };
}

/**
 * R27: how much the total balance and the free balance change when the payment `before` becomes
 * `after`, or is deleted (`after` = `null`). Only movements on or after `startDate` count (D1).
 */
export function budgetPaymentEffect(
  before: BudgetPaymentDraft,
  after: BudgetPaymentDraft | null,
  setAside: number,
  startDate: IsoDate,
): { effectCents: number; freeEffectCents: number } {
  const [then, now] = [after, before].map((payment) => {
    const parts = payment ? budgetPaymentMovements(payment, setAside) : [];
    const movements = parts.map((part) => ({ ...part, id: 0, cycleId: null }));
    return {
      total: totalBalance(movements, startDate),
      free: freeBalance(movements, startDate),
    };
  });
  return { effectCents: then.total - now.total, freeEffectCents: then.free - now.free };
}
