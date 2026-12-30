/**
 * The first run: the start date and the opening balances (R1, R10, R11, R18, D1, D3).
 * All amounts are integer cents.
 */
import { freeBalance, totalBalance } from './balances';
import { EARLIEST_DATE } from './dates';
import { checkPocketName } from './savings';
import type { FixedPayment, IsoDate, Movement, MovementDraft, Pocket } from './types';

export interface OpeningPocket {
  /** `null` = a savings pocket that will be created. */
  pocketId: number | null;
  name: string;
  /** `null` when the typed text is not a valid amount. */
  amountCents: number | null;
}

/** What I had at the start date, before the movements of that day (R18). */
export interface Openings {
  /** The account: what is outside the savings pockets. `null` when it is not a valid amount. */
  accountCents: number | null;
  pockets: readonly OpeningPocket[];
}

/**
 * R18, R28: what is wrong with a start date, or `null`. It can be up to today, today included.
 * `firstDate` is the date of the first thing already recorded (`null` = nothing): the start date
 * can be that day or an earlier one.
 */
export function validateStartDate(
  date: IsoDate | null,
  today: IsoDate,
  firstDate: IsoDate | null,
): 'required' | 'future' | 'after_first' | null {
  if (date === null) return 'required';
  if (date > today) return 'future';
  return firstDate !== null && date > firstDate ? 'after_first' : null;
}

/** Only the wrong fields. */
export interface OpeningPocketErrors {
  name?: 'required' | 'taken';
  amount?: 'invalid';
}

export interface OpeningErrors {
  account?: 'invalid';
  /** One entry per pocket, in the same order; `{}` when it is right. */
  pockets: OpeningPocketErrors[];
}

const isOpeningAmount = (cents: number | null): cents is number =>
  cents !== null && Number.isSafeInteger(cents) && cents >= 0;

const validCents = (cents: number | null) => (isOpeningAmount(cents) ? cents : 0);

/**
 * R10, R18: `null` when the opening balances can be saved.
 * - An amount must be a whole number of cents, 0 or more.
 * - A **new** pocket (`pocketId: null`) needs a name that no open savings pocket has and that no
 *   other new pocket before it in the list has. Spaces around it and capital letters do not
 *   matter. The name of an existing pocket is not checked.
 */
export function validateOpenings(
  openings: Openings,
  existing: readonly Pocket[],
): OpeningErrors | null {
  const taken = [...existing];
  const errors: OpeningErrors = {
    pockets: openings.pockets.map(({ pocketId, name, amountCents }) => {
      const wrong: OpeningPocketErrors = {};
      if (pocketId === null) {
        const problem = checkPocketName(name, taken);
        if (problem) wrong.name = problem;
        // The next new pockets cannot repeat this name.
        taken.push({ id: -1, name, type: 'savings', closedAt: null, dueDate: null, createdAt: '' });
      }
      if (!isOpeningAmount(amountCents)) wrong.amount = 'invalid';
      return wrong;
    }),
  };
  if (!isOpeningAmount(openings.accountCents)) errors.account = 'invalid';
  const allRight = !errors.account && errors.pockets.every((e) => !e.name && !e.amount);
  return allRight ? null : errors;
}

/** R1, R18: the account plus every pocket. An amount that is not valid yet counts as 0. */
export function openingTotal(openings: Openings): number {
  return openings.pockets.reduce(
    (total, { amountCents }) => total + validCents(amountCents),
    validCents(openings.accountCents),
  );
}

/**
 * R18, D3: the movement of an opening balance: money that comes into a place (`null` = the free
 * balance) on the start date. `null` for 0, which needs no movement. No category, note or links.
 */
export function openingDraft(
  pocketId: number | null,
  amountCents: number,
  startDate: IsoDate,
): MovementDraft | null {
  if (amountCents === 0) return null;
  return {
    date: startDate,
    kind: 'opening',
    amountCents,
    fromPocketId: null,
    toPocketId: pocketId,
    category: null,
    note: null,
    fixedExpenseId: null,
    fixedPaymentId: null,
    budgetId: null,
  };
}

/**
 * R27: how much the total balance and the free balance change when the opening balances become
 * `after`. `movements` is everything saved now, in any order; only those of kind `opening` matter.
 */
export function openingEffect(
  movements: readonly Movement[],
  after: Openings,
): { effectCents: number; freeEffectCents: number } {
  const saved = movements.filter(({ kind }) => kind === 'opening');
  return {
    effectCents: openingTotal(after) - totalBalance(saved, EARLIEST_DATE),
    freeEffectCents: validCents(after.accountCents) - freeBalance(saved, EARLIEST_DATE),
  };
}

/**
 * The date of the first thing recorded, in any order: a movement, or a payment by its `date`.
 * Deleted payments (amount 0) do not count. `null` when there is nothing.
 */
export function firstDate(
  movements: readonly Movement[],
  payments: readonly FixedPayment[],
): IsoDate | null {
  const dates = [...movements, ...payments.filter(({ amountCents }) => amountCents > 0)].map(
    ({ date }) => date,
  );
  return dates.reduce<IsoDate | null>(
    (first, date) => (first === null || date < first ? date : first),
    null,
  );
}
