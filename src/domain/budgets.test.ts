/**
 * @jest-environment node
 */
import { canSpend, freeBalance, pocketBalance, totalBalance } from './balances';
import {
  budgetPaymentEffect,
  budgetPaymentExpense,
  budgetPaymentMovements,
  budgetPayments,
  budgetsSummary,
  checkBudget,
  maxBudgetCents,
  NEW_BUDGET,
  setAsideCents,
  setAsideDraft,
  type BudgetPayment,
  type BudgetPaymentDraft,
} from './budgets';
import type { IsoDate, Movement, MovementDraft, Pocket, PocketType } from './types';

// Base example of docs/business-rules.md: salary 2 000 €, savings 20 %, fixed costs 900 €.
const START = '2026-12-04';
const TODAY = '2026-12-30';
const FIXED = 1;
const LIVRET = 2;
const GIFT = 3;
const TRIP = 4;
/** Pending savings of the base example (R6). */
const PENDING = 40000;

let nextId = 1;

/** A movement as `data/` stores it: only states what matters. */
function record(draft: Partial<MovementDraft> & Pick<MovementDraft, 'kind' | 'amountCents'>) {
  const movement: Movement = {
    id: nextId++,
    date: '2026-12-10',
    fromPocketId: null,
    toPocketId: null,
    category: null,
    note: null,
    fixedExpenseId: null,
    fixedPaymentId: null,
    budgetId: null,
    cycleId: null,
    ...draft,
  };
  return movement;
}

function transfer(
  amountCents: number,
  fromPocketId: number | null,
  toPocketId: number | null,
  date: IsoDate = '2026-12-10',
) {
  return record({ kind: 'transfer', amountCents, fromPocketId, toPocketId, date });
}

function pocket(id: number, type: PocketType, over: Partial<Pocket> = {}): Pocket {
  return {
    id,
    name: `Pocket ${id}`,
    type,
    closedAt: null,
    dueDate: null,
    createdAt: '2026-12-05T10:00:00.000Z',
    ...over,
  };
}

/** The salary arrives and 900 € are set aside: free balance 1 100 €, can spend 700 €. */
function base(): Movement[] {
  return [
    record({ kind: 'salary', amountCents: 200000, date: '2026-12-05' }),
    transfer(90000, null, FIXED, '2026-12-05'),
  ];
}

/** Base example plus "Birthday gift" holding `cents`. */
function withGift(cents = 6000): Movement[] {
  return [...base(), record(setAsideDraft(GIFT, cents, '2026-12-10'))];
}

function draft(amountCents: number, over: Partial<BudgetPaymentDraft> = {}): BudgetPaymentDraft {
  return {
    budgetId: GIFT,
    date: '2026-12-15',
    amountCents,
    category: 'leisure',
    note: null,
    ...over,
  };
}

/** Records the payment of a budget, splitting it with what the budget holds. */
function pay(movements: readonly Movement[], payment: BudgetPaymentDraft): Movement[] {
  const held = setAsideCents(movements, payment.budgetId, START);
  return [...movements, ...budgetPaymentMovements(payment, held).map(record)];
}

/** The list without the movements of the payment of a budget. */
function unpay(movements: readonly Movement[], budgetId = GIFT): Movement[] {
  return movements.filter((m) => m.budgetId !== budgetId);
}

const spendable = (movements: readonly Movement[]) =>
  canSpend(freeBalance(movements, START), PENDING);

/** One movement of a payment, as `budgetPaymentMovements` must return it. */
function part(over: Partial<MovementDraft> & Pick<MovementDraft, 'kind' | 'amountCents'>) {
  return {
    date: '2026-12-15',
    fromPocketId: null,
    toPocketId: null,
    category: null,
    note: null,
    fixedExpenseId: null,
    fixedPaymentId: null,
    budgetId: GIFT,
    ...over,
  };
}

describe('setAsideDraft', () => {
  it('R16, D3: a transfer from the free balance to the budget, without note or links', () => {
    expect(setAsideDraft(GIFT, 6000, '2026-12-10')).toEqual({
      date: '2026-12-10',
      kind: 'transfer',
      amountCents: 6000,
      fromPocketId: null,
      toPocketId: GIFT,
      category: null,
      note: null,
      fixedExpenseId: null,
      fixedPaymentId: null,
      budgetId: null,
    });
  });

  it('R16: I create "Birthday gift 60 €": can spend 700 → 640 €', () => {
    const list = withGift();

    expect(spendable(list)).toBe(64000);
    expect(totalBalance(list, START)).toBe(200000);
  });

  it('R16: changed from 60 € to 80 € before paying: can spend 620 €', () => {
    const list = [...withGift(), record(setAsideDraft(GIFT, 2000, '2026-12-11'))];

    expect(spendable(list)).toBe(62000);
    expect(setAsideCents(list, GIFT, START)).toBe(8000);
  });

  it('R16: changed from 60 € to 50 € before paying: can spend 650 €', () => {
    const list = [...withGift(), transfer(1000, GIFT, null)];

    expect(spendable(list)).toBe(65000);
    expect(setAsideCents(list, GIFT, START)).toBe(5000);
  });

  it('R16: a budget of 900 €, more than "can spend": can spend −200 €', () => {
    expect(
      checkBudget({ name: 'Trip', amountCents: 90000, dueDate: null }, 110000, NEW_BUDGET, TODAY),
    ).toBeNull();
    expect(spendable(withGift(90000))).toBe(-20000);
  });
});

describe('maxBudgetCents', () => {
  it('R16: a new budget can hold the whole free balance', () => {
    expect(maxBudgetCents(110000, 0)).toBe(110000);
  });

  it('R16: a budget that is raised can hold what it has plus the free balance', () => {
    expect(maxBudgetCents(104000, 6000)).toBe(110000);
  });

  it('R16: with a free balance of 0, only what it holds', () => {
    expect(maxBudgetCents(0, 6000)).toBe(6000);
    expect(maxBudgetCents(0, 0)).toBe(0);
  });

  it('R16: a free balance below 0 adds nothing and takes nothing away', () => {
    expect(maxBudgetCents(-5000, 6000)).toBe(6000);
    expect(maxBudgetCents(-5000, 0)).toBe(0);
  });
});

describe('checkBudget: the date', () => {
  const check = (dueDate: string | null, before: string | null = null) =>
    checkBudget(
      { name: 'Birthday gift', amountCents: 6000, dueDate },
      110000,
      { amountCents: 6000, dueDate: before },
      TODAY,
    );

  it('R16: on 30 Dec, 3 Jan can be saved and 29 Dec cannot', () => {
    expect(check('2027-01-03')).toBeNull();
    expect(check('2026-12-29')).toEqual({ dueDate: 'past' });
  });

  it('R16: today can be saved, and so can a budget without a date', () => {
    expect(check(TODAY)).toBeNull();
    expect(check(null)).toBeNull();
    expect(check(null, '2026-12-20')).toBeNull();
  });

  it('R16: a budget keeps a date that has passed, but cannot get another one', () => {
    expect(check('2026-12-20', '2026-12-20')).toBeNull();
    expect(check('2026-12-21', '2026-12-20')).toEqual({ dueDate: 'past' });
  });

  it('says everything that is wrong at once', () => {
    const fields = { name: ' ', amountCents: null, dueDate: '2026-12-29' };
    expect(checkBudget(fields, 110000, NEW_BUDGET, TODAY)).toEqual({
      name: 'required',
      amount: 'invalid',
      dueDate: 'past',
    });
  });
});

describe('checkBudget', () => {
  const check = (amountCents: number | null, free = 110000, current = 0, name = 'Birthday gift') =>
    checkBudget(
      { name, amountCents, dueDate: null },
      free,
      { amountCents: current, dueDate: null },
      TODAY,
    );

  it('R16: "Birthday gift 60 €" can be saved', () => {
    expect(check(6000)).toBeNull();
  });

  it('R16: a budget of 1,200 € with 1,100 € free is not saved', () => {
    expect(check(120000)).toEqual({ amount: 'too_high' });
  });

  it('R16: exactly the free balance can be saved, one cent more cannot', () => {
    expect(check(110000)).toBeNull();
    expect(check(110001)).toEqual({ amount: 'too_high' });
  });

  it('R16: raising counts what the budget already holds', () => {
    expect(check(110000, 104000, 6000)).toBeNull();
    expect(check(110001, 104000, 6000)).toEqual({ amount: 'too_high' });
  });

  it('R16: with a negative free balance a budget can be kept or lowered, not raised', () => {
    expect(check(6000, -2000, 6000)).toBeNull();
    expect(check(5000, -2000, 6000)).toBeNull();
    expect(check(6001, -2000, 6000)).toEqual({ amount: 'too_high' });
  });

  it('R16: with a negative free balance no new budget can be saved', () => {
    expect(check(1, -2000, 0)).toEqual({ amount: 'too_high' });
  });

  it('R16: the name cannot be empty', () => {
    expect(check(6000, 110000, 0, '')).toEqual({ name: 'required' });
  });

  it('R16: the name cannot be only spaces', () => {
    expect(check(6000, 110000, 0, '   ')).toEqual({ name: 'required' });
  });

  it.each([null, 0, -100, 10.5, Number.NaN])('R16: the amount %p is invalid', (amountCents) => {
    expect(check(amountCents)).toEqual({ amount: 'invalid' });
  });

  it('R16: one entry per wrong field', () => {
    expect(check(null, 110000, 0, ' ')).toEqual({ name: 'required', amount: 'invalid' });
    expect(check(120000, 110000, 0, '')).toEqual({ name: 'required', amount: 'too_high' });
  });

  it('R16: one cent can be saved', () => {
    expect(check(1)).toBeNull();
  });
});

describe('setAsideCents', () => {
  it('R16: nothing for an empty list', () => {
    expect(setAsideCents([], GIFT, START)).toBe(0);
  });

  it('R16: what an open budget holds, not counting other budgets', () => {
    const list = [...withGift(), record(setAsideDraft(TRIP, 3000, '2026-12-11'))];

    expect(setAsideCents(list, GIFT, START)).toBe(6000);
    expect(setAsideCents(list, TRIP, START)).toBe(3000);
  });

  it.each([5500, 6000, 7000])(
    'R16: after a payment of %i cents it is still the 60 € that the payment can use',
    (amountCents) => {
      const list = pay(withGift(), draft(amountCents));

      expect(setAsideCents(list, GIFT, START)).toBe(6000);
    },
  );

  it('D1: money set aside before the start date does not count', () => {
    const list = [transfer(6000, null, GIFT, '2026-12-03')];

    expect(setAsideCents(list, GIFT, START)).toBe(0);
  });

  it('D1: money set aside on the start date counts', () => {
    const list = [transfer(6000, null, GIFT, START)];

    expect(setAsideCents(list, GIFT, START)).toBe(6000);
  });

  it('D3: a negative amount from inconsistent data is shown, not hidden', () => {
    const list = [transfer(6000, null, GIFT), transfer(7000, GIFT, null)];

    expect(setAsideCents(list, GIFT, START)).toBe(-1000);
  });
});

describe('budgetPaymentMovements', () => {
  const fromBudget = (amountCents: number, over: Partial<MovementDraft> = {}) =>
    part({
      kind: 'expense',
      amountCents,
      fromPocketId: GIFT,
      category: 'leisure',
      note: 'Present',
      ...over,
    });
  const fromFree = (amountCents: number) => fromBudget(amountCents, { fromPocketId: null });
  const goesBack = (amountCents: number) =>
    part({ kind: 'transfer', amountCents, fromPocketId: GIFT });
  const payment = (amountCents: number) => draft(amountCents, { note: 'Present' });

  it('R16, D3: less than the budget: expense of 55 € from it and 5 € go back', () => {
    expect(budgetPaymentMovements(payment(5500), 6000)).toEqual([fromBudget(5500), goesBack(500)]);
  });

  it('R16, D3: more than the budget: 60 € from it and 10 € from the free balance', () => {
    expect(budgetPaymentMovements(payment(7000), 6000)).toEqual([fromBudget(6000), fromFree(1000)]);
  });

  it('R16: the exact amount of the budget is one expense', () => {
    expect(budgetPaymentMovements(payment(6000), 6000)).toEqual([fromBudget(6000)]);
  });

  it('R16: a budget that holds 0 pays all from the free balance', () => {
    expect(budgetPaymentMovements(payment(5500), 0)).toEqual([fromFree(5500)]);
  });

  it('R22: both expenses have the category and keep a null note', () => {
    const parts = budgetPaymentMovements(draft(7000, { category: 'health' }), 6000);

    expect(parts.map((m) => [m.category, m.note])).toEqual([
      ['health', null],
      ['health', null],
    ]);
  });

  it('R16: I pay 55 €: 5 € go back and can spend is 645 €', () => {
    const list = pay(withGift(), draft(5500));

    expect(spendable(list)).toBe(64500);
    expect(totalBalance(list, START)).toBe(194500);
    expect(pocketBalance(list, GIFT, START)).toBe(0);
  });

  it('R16: I pay 70 €: can spend 630 €', () => {
    const list = pay(withGift(), draft(7000));

    expect(spendable(list)).toBe(63000);
    expect(totalBalance(list, START)).toBe(193000);
    expect(pocketBalance(list, GIFT, START)).toBe(0);
  });

  it('R6: paying from the budget does not change what I can spend', () => {
    const list = pay(withGift(), draft(6000));

    expect(spendable(list)).toBe(64000);
    expect(totalBalance(list, START)).toBe(194000);
  });

  it('D3: budget 60 €, gift 80 €: budget 0 €, free −20 €', () => {
    const opening = record({ kind: 'opening', amountCents: 6000, date: START });
    const list = pay([opening, record(setAsideDraft(GIFT, 6000, START))], draft(8000));

    expect(pocketBalance(list, GIFT, START)).toBe(0);
    expect(freeBalance(list, START)).toBe(-2000);
    expect(totalBalance(list, START)).toBe(-2000);
  });

  it('R16: paid with 70 € and corrected to 55 €: can spend 645 €', () => {
    const paid = pay(withGift(), draft(7000));
    const held = setAsideCents(paid, GIFT, START);
    const list = [...unpay(paid), ...budgetPaymentMovements(draft(5500), held).map(record)];

    expect(spendable(list)).toBe(64500);
    expect(pocketBalance(list, GIFT, START)).toBe(0);
  });

  it('R16: that payment deleted: the budget holds 60 € again and can spend is 640 €', () => {
    const list = unpay(pay(withGift(), draft(5500)));

    expect(pocketBalance(list, GIFT, START)).toBe(6000);
    expect(spendable(list)).toBe(64000);
  });

  it('R16: deleting a payment gives the budget its money back, even with free below 0', () => {
    const paid = pay(withGift(), draft(4000));
    // Everything that was free, including the 20 € that went back, is spent.
    const spent = record({ kind: 'expense', amountCents: 106000, category: 'other' });
    const list = unpay([...paid, spent]);

    expect(pocketBalance(list, GIFT, START)).toBe(6000);
    expect(freeBalance(list, START)).toBe(-2000);
  });
});

describe('budgetPayments', () => {
  const sorted = (payments: BudgetPayment[]) =>
    [...payments].sort((a, b) => a.budgetId - b.budgetId);

  /** The movements of a payment with chosen ids, to check which one the payment takes. */
  function stored(payment: BudgetPaymentDraft, setAside: number, firstId: number): Movement[] {
    return budgetPaymentMovements(payment, setAside).map((m, i) => ({
      ...m,
      id: firstId + i,
      cycleId: null,
    }));
  }

  it('R16: no payments for an empty list', () => {
    expect(budgetPayments([])).toEqual([]);
  });

  it('R16: setting money aside and cancelling are not payments', () => {
    expect(budgetPayments([...withGift(), transfer(6000, GIFT, null)])).toEqual([]);
  });

  it.each([
    ['less than the budget', 5500],
    ['the exact budget', 6000],
    ['more than the budget', 7000],
  ])('R16: reads back a payment of %s', (_label, amountCents) => {
    const payment = draft(amountCents, { note: 'Present' });
    const list = [...withGift(), ...stored(payment, 6000, 100)];

    expect(budgetPayments(list)).toEqual([{ ...payment, id: 100 }]);
  });

  it('R16: reads back a payment from a budget that held 0', () => {
    const payment = draft(5500);

    expect(budgetPayments(stored(payment, 0, 100))).toEqual([{ ...payment, id: 100 }]);
  });

  it('R16: several budgets, movements in any order, and the lowest id of each', () => {
    const gift = draft(7000);
    const trip = draft(2000, { budgetId: TRIP, date: '2026-12-20', category: 'transport' });
    const list = [...base(), ...stored(gift, 6000, 100), ...stored(trip, 3000, 200)].reverse();

    expect(sorted(budgetPayments(list))).toEqual([
      { ...gift, id: 100 },
      { ...trip, id: 200 },
    ]);
  });
});

describe('budgetPaymentExpense', () => {
  it('R16: shows the payment as one expense with its full amount', () => {
    const shown = budgetPaymentExpense({ ...draft(7000, { note: 'Present' }), id: 100 });

    expect(shown).toEqual({
      id: 100,
      date: '2026-12-15',
      kind: 'expense',
      amountCents: 7000,
      // AMBIGUOUS: the contract does not say where the shown expense comes from. R16 says the
      // expense is "paid from" the budget, so it is read as `fromPocketId` = the budget.
      fromPocketId: GIFT,
      toPocketId: null,
      category: 'leisure',
      note: 'Present',
      fixedExpenseId: null,
      fixedPaymentId: null,
      budgetId: GIFT,
      cycleId: null,
    });
  });
});

describe('budgetPaymentEffect', () => {
  it('R16, R27: 70 € corrected to 55 €: balance +15 €, free +15 €', () => {
    expect(budgetPaymentEffect(draft(7000), draft(5500), 6000, START)).toEqual({
      effectCents: 1500,
      freeEffectCents: 1500,
    });
  });

  it('R16, R27: the 55 € payment deleted: balance +55 €, free −5 €', () => {
    expect(budgetPaymentEffect(draft(5500), null, 6000, START)).toEqual({
      effectCents: 5500,
      freeEffectCents: -500,
    });
  });

  it('R27: a payment of more than the budget deleted: the part from free comes back', () => {
    expect(budgetPaymentEffect(draft(7000), null, 6000, START)).toEqual({
      effectCents: 7000,
      freeEffectCents: 1000,
    });
  });

  it('R27: a higher amount takes more from the balance and from free', () => {
    expect(budgetPaymentEffect(draft(5500), draft(7000), 6000, START)).toEqual({
      effectCents: -1500,
      freeEffectCents: -1500,
    });
  });

  it('R27: changing only the category, note or date changes no money', () => {
    const after = draft(5500, { category: 'health', note: 'Present', date: '2026-12-16' });

    expect(budgetPaymentEffect(draft(5500), after, 6000, START)).toEqual({
      effectCents: 0,
      freeEffectCents: 0,
    });
  });

  it('D1: a payment on the start date counts', () => {
    expect(budgetPaymentEffect(draft(5500, { date: START }), null, 6000, START)).toEqual({
      effectCents: 5500,
      freeEffectCents: -500,
    });
  });

  it('D1: a payment before the start date does not count', () => {
    const before = draft(5500, { date: '2026-12-03' });

    expect(budgetPaymentEffect(before, null, 6000, START)).toEqual({
      effectCents: 0,
      freeEffectCents: 0,
    });
  });

  it('D1: moving a payment before the start date removes its movements from the balances', () => {
    const after = draft(5500, { date: '2026-12-03' });

    expect(budgetPaymentEffect(draft(5500), after, 6000, START)).toEqual({
      effectCents: 5500,
      freeEffectCents: -500,
    });
  });
});

describe('budgetsSummary', () => {
  const fixed = pocket(FIXED, 'fixed');
  const livret = pocket(LIVRET, 'savings', { name: 'Livret A' });
  const gift = pocket(GIFT, 'budget', { name: 'Birthday gift' });
  const trip = pocket(TRIP, 'budget', { name: 'Trip' });

  it('R16: nothing without pockets or movements', () => {
    expect(budgetsSummary([], [], START)).toEqual({ open: [], totalCents: 0 });
  });

  it('R10: only the budget of "Fixed costs" 900 €, "Livret A" and "Birthday gift" 60 €', () => {
    const list = [...withGift(), transfer(60000, null, LIVRET)];

    expect(budgetsSummary([fixed, livret, gift], list, START)).toEqual({
      open: [{ pocket: gift, balanceCents: 6000 }],
      totalCents: 6000,
    });
  });

  it('R16: in the order of the pockets, with what each holds', () => {
    const list = [...withGift(), transfer(3000, null, TRIP)];

    expect(budgetsSummary([trip, fixed, gift], list, START)).toEqual({
      open: [
        { pocket: trip, balanceCents: 3000 },
        { pocket: gift, balanceCents: 6000 },
      ],
      totalCents: 9000,
    });
  });

  it('R16: cancelled: the money goes back, the budget is closed and can spend is 700 €', () => {
    const list = [...withGift(), transfer(6000, GIFT, null)];
    const closed = { ...gift, closedAt: '2026-12-12T10:00:00.000Z' };

    expect(budgetsSummary([fixed, closed], list, START)).toEqual({ open: [], totalCents: 0 });
    expect(spendable(list)).toBe(70000);
  });

  it('R16: a budget lasts across cycles until it is paid or cancelled', () => {
    const list = [
      ...withGift(),
      record({ kind: 'salary', amountCents: 200000, date: '2027-01-05' }),
    ];

    expect(budgetsSummary([gift], list, START)).toEqual({
      open: [{ pocket: gift, balanceCents: 6000 }],
      totalCents: 6000,
    });
  });

  it('D1: movements before the start date do not count, those on it do', () => {
    const list = [transfer(1000, null, GIFT, '2026-12-03'), transfer(6000, null, GIFT, START)];

    expect(budgetsSummary([gift], list, START)).toEqual({
      open: [{ pocket: gift, balanceCents: 6000 }],
      totalCents: 6000,
    });
  });

  it('D3: a negative budget from inconsistent data is shown, not hidden', () => {
    const list = [transfer(6000, null, GIFT), transfer(7000, GIFT, null)];

    expect(budgetsSummary([gift], list, START)).toEqual({
      open: [{ pocket: gift, balanceCents: -1000 }],
      totalCents: -1000,
    });
  });
});

/** Small seeded generator, so that a failure can be reproduced. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe('R9: random lives of budgets', () => {
  type Budget = {
    pocket: Pocket;
    heldCents: number;
    payment: BudgetPaymentDraft | null;
  };

  it('R9, R16, R27: created, changed, paid, corrected, deleted and cancelled (300 seeds)', () => {
    for (let seed = 1; seed <= 300; seed++) {
      const rnd = mulberry32(seed);
      const int = (min: number, max: number) => min + Math.floor(rnd() * (max - min + 1));
      const pick = <T>(list: readonly T[]): T => list[int(0, list.length - 1)];
      const date = () => `2026-12-${String(int(4, 28)).padStart(2, '0')}`;

      let movements: Movement[] = [
        // Imported history, before the start date: it never counts (D1).
        record({
          kind: 'expense',
          amountCents: int(1, 9000),
          category: 'other',
          date: '2026-12-03',
        }),
        record({ kind: 'opening', amountCents: int(0, 50000), date: START }),
      ];
      let expectedTotal = movements[1].amountCents;
      const budgets: Budget[] = [];
      let nextPocketId = 10;

      for (let step = 0; step < 30; step++) {
        const open = budgets.filter((b) => b.pocket.closedAt === null);
        const paid = budgets.filter((b) => b.payment !== null);
        const free = freeBalance(movements, START);
        const action = int(0, 8);

        if (action === 0 && free > 0) {
          const id = nextPocketId++;
          const cents = int(1, free);
          const errors = checkBudget(
            { name: 'B', amountCents: cents, dueDate: null },
            free,
            NEW_BUDGET,
            TODAY,
          );
          expect({ seed, errors }).toEqual({ seed, errors: null });
          movements.push(record(setAsideDraft(id, cents, date())));
          budgets.push({ pocket: pocket(id, 'budget'), heldCents: cents, payment: null });
        } else if (action === 1 && open.length > 0) {
          const b = pick(open);
          const max = maxBudgetCents(free, b.heldCents);
          expect({ seed, max }).toEqual({ seed, max: b.heldCents + Math.max(free, 0) });
          const cents = int(1, max);
          if (cents > b.heldCents) {
            movements.push(record(setAsideDraft(b.pocket.id, cents - b.heldCents, date())));
          } else if (cents < b.heldCents) {
            movements.push(transfer(b.heldCents - cents, b.pocket.id, null, date()));
          }
          b.heldCents = cents;
        } else if (action === 2 && open.length > 0) {
          const b = pick(open);
          const payment = draft(int(1, 2 * b.heldCents), { budgetId: b.pocket.id, date: date() });
          movements = pay(movements, payment);
          b.payment = payment;
          b.pocket = { ...b.pocket, closedAt: '2026-12-20T10:00:00.000Z' };
          expectedTotal -= payment.amountCents;
        } else if ((action === 3 || action === 4) && paid.length > 0) {
          const b = pick(paid);
          const before = b.payment as BudgetPaymentDraft;
          const after =
            action === 3
              ? draft(int(1, 2 * b.heldCents), { budgetId: b.pocket.id, date: date() })
              : null;
          const held = setAsideCents(movements, b.pocket.id, START);
          expect({ seed, held }).toEqual({ seed, held: b.heldCents });
          const effect = budgetPaymentEffect(before, after, held, START);
          const totalBefore = totalBalance(movements, START);
          movements = unpay(movements, b.pocket.id);
          if (after) {
            movements.push(...budgetPaymentMovements(after, held).map(record));
          } else {
            b.pocket = { ...b.pocket, closedAt: null };
          }
          b.payment = after;
          expectedTotal += before.amountCents - (after?.amountCents ?? 0);
          expect({ seed, effect }).toEqual({
            seed,
            effect: {
              effectCents: totalBalance(movements, START) - totalBefore,
              freeEffectCents: freeBalance(movements, START) - free,
            },
          });
        } else if (action === 5 && open.length > 0) {
          const b = pick(open);
          movements.push(transfer(b.heldCents, b.pocket.id, null, date()));
          b.heldCents = 0;
          b.pocket = { ...b.pocket, closedAt: '2026-12-20T10:00:00.000Z' };
        } else if (action === 6) {
          // An expense from the free balance is never blocked: it can leave it below 0.
          const cents = int(1, 20000);
          movements.push(
            record({ kind: 'expense', amountCents: cents, category: 'other', date: date() }),
          );
          expectedTotal -= cents;
        } else {
          const cents = int(1, 20000);
          movements.push(record({ kind: 'other_income', amountCents: cents, date: date() }));
          expectedTotal += cents;
        }

        const pockets = budgets.map((b) => b.pocket);
        const balances = pockets.map((p) => pocketBalance(movements, p.id, START));
        const total = totalBalance(movements, START);
        const inPockets = balances.reduce((sum, cents) => sum + cents, 0);
        const stillOpen = budgets.filter((b) => b.pocket.closedAt === null);

        expect({ seed, step, total }).toEqual({ seed, step, total: expectedTotal });
        expect({ seed, step, total }).toEqual({
          seed,
          step,
          total: freeBalance(movements, START) + inPockets,
        });
        // No budget is negative, and a paid or cancelled one holds 0.
        expect({ seed, step, balances }).toEqual({
          seed,
          step,
          balances: budgets.map((b) => (b.pocket.closedAt === null ? b.heldCents : 0)),
        });
        expect({ seed, step, summary: budgetsSummary(pockets, movements, START) }).toEqual({
          seed,
          step,
          summary: {
            open: stillOpen.map((b) => ({ pocket: b.pocket, balanceCents: b.heldCents })),
            totalCents: stillOpen.reduce((sum, b) => sum + b.heldCents, 0),
          },
        });
        const readBack = budgetPayments(movements)
          .map(({ id: _id, ...payment }) => payment)
          .sort((a, b) => a.budgetId - b.budgetId);
        expect({ seed, step, readBack }).toEqual({
          seed,
          step,
          readBack: budgets.flatMap((b) => (b.payment ? [b.payment] : [])),
        });
      }
    }
  });
});
