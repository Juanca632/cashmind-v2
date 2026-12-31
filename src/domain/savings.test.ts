import {
  checkChange,
  checkPocketName,
  closingMove,
  cycleSavings,
  freeEffect,
  moveDraft,
  moveResult,
  pocketChange,
  quickMoves,
  savedShare,
  savingsSummary,
  type Change,
  payingPockets,
} from './savings';
import type { Cycle, IsoDate, Movement, MovementDraft, Pocket, PocketType } from './types';

// Base example of docs/business-rules.md: salary 2,000 €, savings 20 %, fixed costs 900 €.
const START = '2026-12-04';
const BEFORE_START = '2026-12-03';
const SALARY_DAY = '2026-12-05';
const DAY = '2026-12-10';
const TODAY = '2026-12-14';

const FIXED = 1;
const LIVRET = 2;
const GIFT = 3;
const TRAVEL = 4;
const RAINY = 5;

function pocket(id: number, name: string, type: PocketType, extra: Partial<Pocket> = {}): Pocket {
  return {
    id,
    name,
    type,
    closedAt: null,
    dueDate: null,
    createdAt: '2026-12-04T10:00:00.000Z',
    ...extra,
  };
}

const CLOSED_AT = '2026-12-12T10:00:00.000Z';
const fixedPocket = pocket(FIXED, 'Fixed costs', 'fixed');
const livret = pocket(LIVRET, 'Livret A', 'savings');
const gift = pocket(GIFT, 'Birthday gift', 'budget');
const travel = pocket(TRAVEL, 'Travel', 'savings');
const rainy = pocket(RAINY, 'Rainy day', 'savings');
const POCKETS: Pocket[] = [fixedPocket, livret, gift, travel, rainy];

/** The same pockets, with one of them closed. */
function closing(id: number): Pocket[] {
  return POCKETS.map((p) => (p.id === id ? { ...p, closedAt: CLOSED_AT } : p));
}

let nextId = 1;
function movement(fields: Partial<Movement> & Pick<Movement, 'kind' | 'amountCents'>): Movement {
  return {
    id: nextId++,
    date: DAY,
    fromPocketId: null,
    toPocketId: null,
    category: fields.kind === 'expense' || fields.kind === 'refund' ? 'other' : null,
    note: null,
    fixedExpenseId: null,
    fixedPaymentId: null,
    budgetId: null,
    cycleId: null,
    ...fields,
  };
}

const salary = (amountCents = 200000, date: IsoDate = SALARY_DAY) =>
  movement({ kind: 'salary', amountCents, date });
const opening = (amountCents: number, toPocketId: number | null = null, date: IsoDate = START) =>
  movement({ kind: 'opening', amountCents, toPocketId, date });
const transfer = (
  amountCents: number,
  fromPocketId: number | null,
  toPocketId: number | null,
  date: IsoDate = DAY,
) => movement({ kind: 'transfer', amountCents, fromPocketId, toPocketId, date });
const expense = (amountCents: number, fromPocketId: number | null = null, date: IsoDate = DAY) =>
  movement({ kind: 'expense', amountCents, fromPocketId, date });

/** The movement as a draft, with some fields changed. */
function draft(source: Movement, changes: Partial<MovementDraft> = {}): MovementDraft {
  return {
    date: source.date,
    kind: source.kind,
    amountCents: source.amountCents,
    fromPocketId: source.fromPocketId,
    toPocketId: source.toPocketId,
    category: source.category,
    note: source.note,
    fixedExpenseId: source.fixedExpenseId,
    fixedPaymentId: source.fixedPaymentId,
    budgetId: source.budgetId,
    ...changes,
  };
}

const add = (m: Movement): Change => ({ before: null, after: draft(m) });
const edit = (before: Movement, changes: Partial<MovementDraft>): Change => ({
  before,
  after: draft(before, changes),
});
const remove = (before: Movement): Change => ({ before, after: null });

const short = (pocketId: number | null, availableCents: number, missingCents: number) => ({
  type: 'short',
  pocketId,
  availableCents,
  missingCents,
});
const closed = (pocketId: number) => ({ type: 'closed', pocketId });

function cycle(fields: Partial<Cycle> = {}): Cycle {
  return {
    id: 1,
    salaryMovementId: 1,
    startDate: SALARY_DAY,
    savingsPercent: 20,
    goalCents: 40000,
    fixedReservedCents: 90000,
    savingsDone: false,
    ...fields,
  };
}

/** Salary 2,000 € arrived and 900 € were set aside: free balance 1,100 €. */
function afterSalary(): Movement[] {
  return [salary(), transfer(90000, null, FIXED, SALARY_DAY)];
}

const names = (list: { pocket: Pocket; balanceCents: number }[]) =>
  list.map((s) => [s.pocket.id, s.balanceCents]);

describe('R10: savings pockets', () => {
  // Livret A holds 600 €: 350 € from before this cycle and 250 € saved in it.
  const movements = () => [
    ...afterSalary(),
    opening(35000, LIVRET),
    transfer(25000, null, LIVRET),
    transfer(6000, null, GIFT),
  ];

  it('R10: Livret A holds 600 €, 250 € of them saved this cycle → pending 150 €', () => {
    const list = movements();
    expect(names(savingsSummary(POCKETS, list, START).open)).toEqual([
      [LIVRET, 60000],
      [TRAVEL, 0],
      [RAINY, 0],
    ]);
    expect(cycleSavings([cycle()], list, POCKETS)).toEqual({
      goalCents: 40000,
      savedCents: 25000,
      pendingCents: 15000,
      done: false,
    });
  });

  it('R10: I close Livret A → free balance +600 €, Livret A 0 €, pending 400 €', () => {
    const list = movements();
    const move = closingMove(LIVRET, 60000, TODAY);
    expect(move).toEqual({
      date: TODAY,
      kind: 'transfer',
      amountCents: 60000,
      fromPocketId: LIVRET,
      toPocketId: null,
      category: null,
      note: null,
      fixedExpenseId: null,
      fixedPaymentId: null,
      budgetId: null,
    });
    const change: Change = { before: null, after: move };
    expect(checkChange(change, list, POCKETS, START)).toBeNull();
    expect(freeEffect(change, START)).toBe(60000);

    const after = [...list, movement({ ...move!, id: 9000 })];
    const pockets = closing(LIVRET);
    const summary = savingsSummary(pockets, after, START);
    expect(names(summary.closed)).toEqual([[LIVRET, 0]]);
    expect(summary.totalCents).toBe(0);
    expect(cycleSavings([cycle()], after, pockets)).toEqual({
      goalCents: 40000,
      savedCents: 0,
      pendingCents: 40000,
      done: false,
    });
  });

  it('R10: closing a pocket that holds 0 € moves nothing', () => {
    expect(closingMove(LIVRET, 0, TODAY)).toBeNull();
  });

  it('R10: a reopened pocket holds 0 €', () => {
    const list = [opening(60000, LIVRET), transfer(60000, LIVRET, null, TODAY)];
    expect(names(savingsSummary([livret], list, START).open)).toEqual([[LIVRET, 0]]);
  });

  it('R10: only savings pockets, in the order given, split in open and closed; total is the open ones', () => {
    const list = [
      opening(90000, FIXED),
      opening(6000, GIFT),
      opening(10000, LIVRET),
      opening(20000, TRAVEL),
      opening(30000, RAINY),
    ];
    const pockets = [rainy, gift, { ...travel, closedAt: CLOSED_AT }, fixedPocket, livret];
    const summary = savingsSummary(pockets, list, START);
    expect(summary.open).toEqual([
      { pocket: rainy, balanceCents: 30000 },
      { pocket: livret, balanceCents: 10000 },
    ]);
    expect(names(summary.closed)).toEqual([[TRAVEL, 20000]]);
    expect(summary.totalCents).toBe(40000);
  });

  it('R10: no pockets → empty summary', () => {
    expect(savingsSummary([], [], START)).toEqual({ open: [], closed: [], totalCents: 0 });
  });

  it('R10: a pocket without movements holds 0 €', () => {
    expect(savingsSummary([livret], [], START)).toEqual({
      open: [{ pocket: livret, balanceCents: 0 }],
      closed: [],
      totalCents: 0,
    });
  });

  it('D1: movements before the start date do not count; those on the start date do', () => {
    const list = [
      opening(10000, LIVRET, START),
      transfer(5000, null, LIVRET, BEFORE_START),
      expense(2000, LIVRET, BEFORE_START),
    ];
    expect(savingsSummary([livret], list, START).totalCents).toBe(10000);
  });

  it('D3: a negative savings pocket (inconsistent data) is shown, not hidden', () => {
    const list = [opening(10000, LIVRET), expense(15000, LIVRET)];
    const summary = savingsSummary([livret], list, START);
    expect(names(summary.open)).toEqual([[LIVRET, -5000]]);
    expect(summary.totalCents).toBe(-5000);
  });
});

describe('R10: a closed pocket keeps its movements and their money cannot change', () => {
  const pockets = closing(LIVRET);
  const movedIn = transfer(10000, null, LIVRET);
  const paid = expense(4000, LIVRET);
  const movedOut = transfer(6000, LIVRET, null, TODAY);
  const list = [salary(), movedIn, paid, movedOut];

  it.each<[string, Change]>([
    ['a new move into it', add(transfer(1000, null, LIVRET))],
    ['a new move out of it', add(transfer(1000, LIVRET, null))],
    ['a new expense from it', add(expense(1000, LIVRET))],
    ['deleting a move', remove(movedIn)],
    ['deleting an expense', remove(paid)],
    ['changing the amount', edit(movedIn, { amountCents: 12000 })],
    ['changing the date', edit(movedIn, { date: SALARY_DAY })],
    ['changing the kind', edit(movedIn, { kind: 'opening' })],
    ['moving it to another pocket', edit(movedIn, { toPocketId: TRAVEL })],
    ['moving an expense to the free balance', edit(paid, { fromPocketId: null })],
    ['moving an expense into it', edit(expense(1000), { fromPocketId: LIVRET })],
  ])('R10: closed pocket, %s → not saved', (_, change) => {
    expect(checkChange(change, list, pockets, START)).toEqual(closed(LIVRET));
  });

  it('R10: closed pocket, changing only the note is fine', () => {
    expect(checkChange(edit(movedIn, { note: 'rainy' }), list, pockets, START)).toBeNull();
  });

  it('R10: closed pocket, changing only the category is fine', () => {
    expect(checkChange(edit(paid, { category: 'leisure' }), list, pockets, START)).toBeNull();
  });

  it('R10: `closed` is checked before `short`', () => {
    expect(checkChange(add(expense(50000, LIVRET)), list, pockets, START)).toEqual(closed(LIVRET));
  });

  it('R10: a closed budget pocket is not checked', () => {
    const fromGift = expense(1000, GIFT);
    const all = [opening(6000, GIFT), fromGift];
    expect(
      checkChange(edit(fromGift, { amountCents: 2000 }), all, closing(GIFT), START),
    ).toBeNull();
  });
});

describe('R10: pocket names', () => {
  it('R10: a name no pocket has is fine', () => {
    expect(checkPocketName('House', POCKETS)).toBeNull();
  });

  it.each(['Livret A', 'livret a', 'LIVRET A', '  Livret A  '])(
    'R10: a second open savings pocket named "%s" is taken',
    (name) => {
      expect(checkPocketName(name, POCKETS)).toBe('taken');
    },
  );

  it.each(['', '   '])('R10: the name "%s" is required', (name) => {
    expect(checkPocketName(name, POCKETS)).toBe('required');
  });

  it('R10: with no pockets any name is fine', () => {
    expect(checkPocketName('Livret A', [])).toBeNull();
  });

  it('R10: a closed savings pocket does not take its name', () => {
    expect(checkPocketName('Livret A', closing(LIVRET))).toBeNull();
  });

  it('R10: fixed and budget pockets do not take a name', () => {
    expect(checkPocketName('Birthday gift', POCKETS)).toBeNull();
    expect(checkPocketName('Fixed costs', POCKETS)).toBeNull();
  });

  it('R10: a pocket being renamed does not compete with itself', () => {
    expect(checkPocketName('LIVRET A', POCKETS, LIVRET)).toBeNull();
    expect(checkPocketName('travel', POCKETS, LIVRET)).toBe('taken');
  });

  it('R10: reopening a pocket whose name an open one now has → taken', () => {
    const old = pocket(9, 'livret a', 'savings', { closedAt: CLOSED_AT });
    expect(checkPocketName(old.name, [...POCKETS, old], old.id)).toBe('taken');
  });

  it('R10: reopening a pocket whose name is free is fine', () => {
    expect(checkPocketName('Livret A', closing(LIVRET), LIVRET)).toBeNull();
  });
});

describe('R11: moving money', () => {
  const fields = { amountCents: 25000, date: DAY, note: 'for later' };
  const common = {
    kind: 'transfer',
    category: null,
    fixedExpenseId: null,
    fixedPaymentId: null,
    budgetId: null,
  };

  it('R11: moving in is a transfer from the free balance to the pocket', () => {
    expect(moveDraft(LIVRET, 'in', fields)).toEqual({
      ...fields,
      ...common,
      fromPocketId: null,
      toPocketId: LIVRET,
    });
  });

  it('R11: moving out is a transfer from the pocket to the free balance', () => {
    expect(moveDraft(LIVRET, 'out', { ...fields, note: null })).toEqual({
      ...fields,
      ...common,
      note: null,
      fromPocketId: LIVRET,
      toPocketId: null,
    });
  });

  it('R11: I move 250 € to Livret A → free 850 €, pending 150 €', () => {
    const list = afterSalary();
    const move = moveDraft(LIVRET, 'in', fields);
    const change: Change = { before: null, after: move };
    expect(checkChange(change, list, POCKETS, START)).toBeNull();
    expect(110000 + freeEffect(change, START)).toBe(85000);
    expect(cycleSavings([cycle()], [...list, movement(move)], POCKETS)).toEqual({
      goalCents: 40000,
      savedCents: 25000,
      pendingCents: 15000,
      done: false,
    });
  });

  it('R11: I tap "Done" → pending 0', () => {
    const list = [...afterSalary(), transfer(25000, null, LIVRET)];
    expect(cycleSavings([cycle({ savingsDone: true })], list, POCKETS)).toEqual({
      goalCents: 40000,
      savedCents: 25000,
      pendingCents: 0,
      done: true,
    });
  });

  it('R11: if instead I save 500 € → free 600 €, pending 0', () => {
    const list = afterSalary();
    const move = transfer(50000, null, LIVRET);
    expect(checkChange(add(move), list, POCKETS, START)).toBeNull();
    expect(110000 + freeEffect(add(move), START)).toBe(60000);
    const result = cycleSavings([cycle()], [...list, move], POCKETS);
    expect(result?.savedCents).toBe(50000);
    expect(result?.pendingCents).toBe(0);
  });

  it('R11: with 1,100 € free I try to move 1,200 € → not saved', () => {
    expect(checkChange(add(transfer(120000, null, LIVRET)), afterSalary(), POCKETS, START)).toEqual(
      short(null, 110000, 10000),
    );
  });

  it('R11: I can move exactly what the free balance holds', () => {
    expect(
      checkChange(add(transfer(110000, null, LIVRET)), afterSalary(), POCKETS, START),
    ).toBeNull();
  });

  it('R11: Livret A holds 100 € and I try to take out 150 € → not saved', () => {
    const list = [...afterSalary(), opening(10000, LIVRET)];
    expect(checkChange(add(transfer(15000, LIVRET, null)), list, POCKETS, START)).toEqual(
      short(LIVRET, 10000, 5000),
    );
  });

  it('R11: I can take out exactly what the pocket holds', () => {
    const list = [...afterSalary(), opening(10000, LIVRET)];
    expect(checkChange(add(transfer(10000, LIVRET, null)), list, POCKETS, START)).toBeNull();
  });

  it('D1: money from before the start date cannot be moved', () => {
    const list = [salary(200000, BEFORE_START), opening(10000, null, START)];
    expect(checkChange(add(transfer(15000, null, LIVRET)), list, POCKETS, START)).toEqual(
      short(null, 10000, 5000),
    );
  });

  it('D1: a movement on the start date counts', () => {
    const list = [opening(10000, LIVRET, START)];
    expect(checkChange(add(transfer(10000, LIVRET, null)), list, POCKETS, START)).toBeNull();
  });

  it('D1: with no movements there is nothing to move', () => {
    expect(checkChange(add(transfer(100, null, LIVRET)), [], POCKETS, START)).toEqual(
      short(null, 0, 100),
    );
    expect(checkChange(add(transfer(100, LIVRET, null)), [], POCKETS, START)).toEqual(
      short(LIVRET, 0, 100),
    );
  });
});

describe('R11: savings of the current cycle', () => {
  it('R11: before the first salary there are none', () => {
    expect(cycleSavings([], [opening(10000, LIVRET)], POCKETS)).toBeNull();
  });

  it('R11: nothing moved → pending is the goal', () => {
    expect(cycleSavings([cycle()], [], POCKETS)).toEqual({
      goalCents: 40000,
      savedCents: 0,
      pendingCents: 40000,
      done: false,
    });
  });

  it('R11: I save 400 € and take out 300 € → 300 € pending again', () => {
    const list = [transfer(40000, null, LIVRET), transfer(30000, LIVRET, null, TODAY)];
    const result = cycleSavings([cycle()], list, POCKETS);
    expect(result?.savedCents).toBe(10000);
    expect(result?.pendingCents).toBe(30000);
  });

  it('R11: taking out savings of previous cycles does not create new pending savings', () => {
    const list = [transfer(100000, null, LIVRET, '2026-11-06'), transfer(50000, LIVRET, null, DAY)];
    const cycles = [cycle({ id: 1, startDate: '2026-11-05' }), cycle({ id: 2 })];
    const result = cycleSavings(cycles, list, POCKETS);
    expect(result?.savedCents).toBe(0);
    expect(result?.pendingCents).toBe(40000);
  });

  // AMBIGUOUS: R11 "what I move into savings − what I take out, within the cycle (never below 0)".
  // Read literally as one net total for the cycle: old savings taken out first also absorb what is
  // saved later in the same cycle. The floor is not applied movement by movement.
  it('R11: take out 300 € of old savings, then save 100 € → saved 0 €', () => {
    const list = [
      opening(50000, LIVRET),
      transfer(30000, LIVRET, null, SALARY_DAY),
      transfer(10000, null, LIVRET, DAY),
    ];
    const result = cycleSavings([cycle()], list, POCKETS);
    expect(result?.savedCents).toBe(0);
    expect(result?.pendingCents).toBe(40000);
  });

  it('R11: after "Done", taking out savings makes nothing pending', () => {
    const list = [transfer(40000, null, LIVRET), transfer(30000, LIVRET, null, TODAY)];
    const result = cycleSavings([cycle({ savingsDone: true })], list, POCKETS);
    expect(result?.pendingCents).toBe(0);
    expect(result?.done).toBe(true);
  });

  it('R11: "Done" undone → the pending amount is back', () => {
    const list = [transfer(25000, null, LIVRET)];
    expect(cycleSavings([cycle({ savingsDone: true })], list, POCKETS)?.pendingCents).toBe(0);
    expect(cycleSavings([cycle({ savingsDone: false })], list, POCKETS)?.pendingCents).toBe(15000);
  });

  it('R11: the current cycle is the one that started last, in any order of the list', () => {
    const cycles = [
      cycle({ id: 2, startDate: SALARY_DAY, goalCents: 50000 }),
      cycle({ id: 1, startDate: '2026-11-05', goalCents: 40000, savingsDone: true }),
    ];
    const list = [
      transfer(10000, null, LIVRET, '2026-12-04'),
      transfer(5000, null, LIVRET, SALARY_DAY),
    ];
    expect(cycleSavings(cycles, list, POCKETS)).toEqual({
      goalCents: 50000,
      savedCents: 5000,
      pendingCents: 45000,
      done: false,
    });
  });

  it('R11: several savings pockets add up, and moving between them saves nothing', () => {
    const list = [
      transfer(10000, null, LIVRET),
      transfer(5000, null, TRAVEL),
      transfer(8000, LIVRET, TRAVEL),
    ];
    expect(cycleSavings([cycle()], list, POCKETS)?.savedCents).toBe(15000);
  });

  it('R11: fixed and budget pockets, openings and expenses are not savings', () => {
    const list = [
      transfer(90000, null, FIXED),
      transfer(6000, null, GIFT),
      opening(30000, LIVRET, SALARY_DAY),
      expense(1000),
      expense(2000, LIVRET),
    ];
    expect(cycleSavings([cycle()], list, POCKETS)?.savedCents).toBe(0);
  });

  it('R10: a move into a pocket that is now closed still counts', () => {
    const list = [transfer(10000, null, LIVRET)];
    expect(cycleSavings([cycle()], list, closing(LIVRET))?.savedCents).toBe(10000);
  });

  it('R11: a goal of 0 € → nothing pending', () => {
    expect(cycleSavings([cycle({ goalCents: 0 })], [], POCKETS)?.pendingCents).toBe(0);
  });
});

describe('R26: pay from a savings pocket', () => {
  const list = () => [...afterSalary(), opening(60000, TRAVEL)];

  it('R26: Travel 600 € → flight 450 € → Travel 150 €, free balance and pending unchanged', () => {
    const before = list();
    const flight = expense(45000, TRAVEL);
    expect(checkChange(add(flight), before, POCKETS, START)).toBeNull();
    expect(freeEffect(add(flight), START)).toBe(0);
    const after = [...before, flight];
    expect(savingsSummary([travel], after, START).totalCents).toBe(15000);
    expect(cycleSavings([cycle()], after, POCKETS)).toEqual(
      cycleSavings([cycle()], before, POCKETS),
    );
  });

  it('R26: Travel 600 € → a flight of 650 € → not saved', () => {
    expect(checkChange(add(expense(65000, TRAVEL)), list(), POCKETS, START)).toEqual(
      short(TRAVEL, 60000, 5000),
    );
  });

  it('R26: paying exactly what the pocket holds is saved', () => {
    expect(checkChange(add(expense(60000, TRAVEL)), list(), POCKETS, START)).toBeNull();
  });

  it('R26: correcting a paid flight to more than the pocket held → not saved', () => {
    const flight = expense(45000, TRAVEL);
    const change = edit(flight, { amountCents: 65000 });
    expect(checkChange(change, [...list(), flight], POCKETS, START)).toEqual(
      short(TRAVEL, 60000, 5000),
    );
  });

  it('R26: an expense moved from the free balance to a pocket that cannot pay it → not saved', () => {
    const dinner = expense(65000);
    const change = edit(dinner, { fromPocketId: TRAVEL });
    expect(checkChange(change, [...list(), dinner], POCKETS, START)).toEqual(
      short(TRAVEL, 60000, 5000),
    );
  });

  it('R26: an expense moved from the free balance to a pocket that can pay it is saved', () => {
    const dinner = expense(3000);
    const change = edit(dinner, { fromPocketId: TRAVEL });
    expect(checkChange(change, [...list(), dinner], POCKETS, START)).toBeNull();
    expect(freeEffect(change, START)).toBe(3000);
  });

  it('R26: an expense moved between pockets to one that cannot pay it → not saved', () => {
    const paid = expense(45000, TRAVEL);
    const all = [...list(), opening(10000, LIVRET), paid];
    expect(checkChange(edit(paid, { fromPocketId: LIVRET }), all, POCKETS, START)).toEqual(
      short(LIVRET, 10000, 35000),
    );
  });

  it('R26: an expense moved from a pocket to the free balance is never blocked', () => {
    const paid = expense(45000, TRAVEL);
    const all = [opening(45000, TRAVEL), paid];
    expect(checkChange(edit(paid, { fromPocketId: null }), all, POCKETS, START)).toBeNull();
  });
});

describe('D3: savings pockets never go below 0', () => {
  // 600 € moved to Travel and a flight of 450 € paid from it.
  const moved = transfer(60000, null, TRAVEL);
  const flight = expense(45000, TRAVEL, TODAY);
  const list = [salary(), moved, flight];

  it('D3: changing the 600 € to 400 € → not saved, Travel would be 50 € short', () => {
    expect(checkChange(edit(moved, { amountCents: 40000 }), list, POCKETS, START)).toEqual(
      short(TRAVEL, -45000, 5000),
    );
  });

  it('D3: changing the 600 € to exactly the 450 € paid is saved', () => {
    expect(checkChange(edit(moved, { amountCents: 45000 }), list, POCKETS, START)).toBeNull();
  });

  it('D3: deleting the move of 600 € → not saved', () => {
    expect(checkChange(remove(moved), list, POCKETS, START)).toEqual(short(TRAVEL, -45000, 45000));
  });

  it('D1: redating the move to before the start date → not saved', () => {
    expect(checkChange(edit(moved, { date: BEFORE_START }), list, POCKETS, START)).toEqual(
      short(TRAVEL, -45000, 45000),
    );
  });

  it('D3: deleting the flight is saved', () => {
    expect(checkChange(remove(flight), list, POCKETS, START)).toBeNull();
  });

  // AMBIGUOUS: D3 "the app does not save a correction that would leave one below 0". The contract
  // blocks only a place that loses money, so a correction that improves a broken pocket is saved.
  it('D3: a correction that improves a negative pocket is saved', () => {
    const paid = expense(15000, LIVRET);
    const all = [opening(10000, LIVRET), paid];
    expect(checkChange(edit(paid, { amountCents: 12000 }), all, POCKETS, START)).toBeNull();
  });
});

describe('D3: a move and its correction cannot take from the free balance more than it holds', () => {
  it('D3: raising a move into savings above the free balance → not saved', () => {
    const moved = transfer(25000, null, LIVRET);
    const change = edit(moved, { amountCents: 120000 });
    expect(checkChange(change, [...afterSalary(), moved], POCKETS, START)).toEqual(
      short(null, 110000, 10000),
    );
  });

  // Free balance: 500 € of opening + 600 € taken out of Travel − 800 € spent = 300 €.
  const takenOut = transfer(60000, TRAVEL, null);
  const list = [opening(50000), opening(60000, TRAVEL), takenOut, expense(80000, null, TODAY)];

  it('D3: deleting a move out of savings whose money was spent → not saved', () => {
    expect(checkChange(remove(takenOut), list, POCKETS, START)).toEqual(short(null, -30000, 30000));
  });

  it('D3: lowering a move out of savings below what was spent → not saved', () => {
    expect(checkChange(edit(takenOut, { amountCents: 20000 }), list, POCKETS, START)).toEqual(
      short(null, -30000, 10000),
    );
  });

  it('D3: a savings pocket that is short is reported before the free balance', () => {
    const moved = transfer(10000, null, LIVRET);
    const all = [opening(10000), moved, expense(10000, LIVRET)];
    const change = edit(moved, { toPocketId: TRAVEL, amountCents: 15000 });
    expect(checkChange(change, all, POCKETS, START)).toEqual(short(LIVRET, -10000, 10000));
  });

  // Free balance already at −100 €.
  const movedIn = transfer(30000, null, LIVRET);
  const spent = expense(30000);
  const negative = [opening(50000), movedIn, spent];

  it('D3: a negative free balance does not block taking money out of savings', () => {
    expect(checkChange(add(transfer(5000, LIVRET, null)), negative, POCKETS, START)).toBeNull();
  });

  it('D3: a correction that improves a negative free balance is saved, even if it stays negative', () => {
    expect(checkChange(edit(movedIn, { amountCents: 25000 }), negative, POCKETS, START)).toBeNull();
  });

  it('D3: a new move into savings with a negative free balance → not saved', () => {
    expect(checkChange(add(transfer(5000, null, LIVRET)), negative, POCKETS, START)).toEqual(
      short(null, -10000, 15000),
    );
  });

  it('D3: a note-only change of a move is saved with a negative free balance', () => {
    expect(checkChange(edit(movedIn, { note: 'x' }), negative, POCKETS, START)).toBeNull();
  });

  it('D3: a new expense from the free balance is never blocked', () => {
    expect(checkChange(add(expense(999999)), negative, POCKETS, START)).toBeNull();
    expect(checkChange(add(expense(100)), [], POCKETS, START)).toBeNull();
  });

  it('D3: raising an expense from the free balance is never blocked', () => {
    expect(checkChange(edit(spent, { amountCents: 90000 }), negative, POCKETS, START)).toBeNull();
  });
});

describe('D3: fixed and budget pockets are not checked', () => {
  it.each([
    ['fixed', FIXED],
    ['budget', GIFT],
  ])('D3: an expense above what a %s pocket holds is not blocked here', (_, id) => {
    expect(checkChange(add(expense(5000, id)), [salary()], POCKETS, START)).toBeNull();
  });

  it.each([
    ['fixed', FIXED],
    ['budget', GIFT],
  ])('D3: a correction that leaves a %s pocket below 0 is not blocked here', (_, id) => {
    const setAside = transfer(6000, null, id);
    const all = [salary(), setAside, expense(6000, id)];
    expect(checkChange(remove(setAside), all, POCKETS, START)).toBeNull();
  });

  // AMBIGUOUS: D3 speaks of "a transfer to or from savings"; R11 ("I cannot move to a pocket more
  // than the free balance holds") and the contract ("the movement is a transfer") cover any
  // pocket. Read as: any transfer.
  it('R11: a move into a budget pocket above the free balance → not saved', () => {
    expect(checkChange(add(transfer(6000, null, GIFT)), [opening(5000)], POCKETS, START)).toEqual(
      short(null, 5000, 1000),
    );
  });
});

describe('R27: effect of a correction on the free balance', () => {
  it('R27: a November expense corrected from 50 € to 15 € → +35 €', () => {
    const november = expense(5000, null, '2026-11-10');
    expect(freeEffect(edit(november, { amountCents: 1500 }), '2026-11-01')).toBe(3500);
  });

  const movedIn = transfer(25000, null, LIVRET);
  const movedOut = transfer(10000, LIVRET, null);

  it.each<[string, Change, number]>([
    ['a new move into savings', add(movedIn), -25000],
    ['a new move out of savings', add(movedOut), 10000],
    ['lowering a move into savings', edit(movedIn, { amountCents: 20000 }), 5000],
    ['raising a move into savings', edit(movedIn, { amountCents: 30000 }), -5000],
    ['raising a move out of savings', edit(movedOut, { amountCents: 15000 }), 5000],
    ['deleting a move into savings', remove(movedIn), 25000],
    ['deleting a move out of savings', remove(movedOut), -10000],
    [
      'turning a move in into a move out',
      edit(movedIn, { fromPocketId: LIVRET, toPocketId: null }),
      50000,
    ],
    ['changing the pocket of a move', edit(movedIn, { toPocketId: TRAVEL }), 0],
    ['changing only the note', edit(movedIn, { note: 'x' }), 0],
    ['a move between two pockets', add(transfer(5000, LIVRET, TRAVEL)), 0],
    ['a new expense from a pocket', add(expense(5000, TRAVEL)), 0],
    ['a new expense from the free balance', add(expense(5000)), -5000],
    ['a new salary', add(salary()), 200000],
  ])('R27: %s', (_, change, expected) => {
    expect(freeEffect(change, START)).toBe(expected);
  });

  it('D1: a change before the start date has no effect', () => {
    const old = expense(5000, null, BEFORE_START);
    expect(freeEffect(edit(old, { amountCents: 1500 }), START)).toBe(0);
    expect(freeEffect(remove(old), START)).toBe(0);
    expect(freeEffect(add(old), START)).toBe(0);
  });

  it('D1: redating across the start date adds or removes the whole amount', () => {
    const onStart = expense(5000, null, START);
    expect(freeEffect(edit(onStart, { date: BEFORE_START }), START)).toBe(5000);
    const old = expense(5000, null, BEFORE_START);
    expect(freeEffect(edit(old, { date: START }), START)).toBe(-5000);
  });
});

// --- Property tests -------------------------------------------------------------------------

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

type Random = () => number;
const int = (random: Random, max: number) => Math.floor(random() * max);
const pick = <T>(random: Random, list: readonly T[]): T => list[int(random, list.length)];

const SAVINGS = [LIVRET, TRAVEL, RAINY];
const DATES = [BEFORE_START, START, SALARY_DAY, DAY, TODAY];
/** Round amounts, so that places often end exactly at 0. */
const amount = (random: Random) => (1 + int(random, 8)) * 500;

/** A move into or out of savings, or an expense from savings or from the free balance. */
function randomSpendOrMove(random: Random, kind: 'transfer' | 'expense'): Movement {
  const date = pick(random, DATES);
  if (kind === 'expense') {
    return expense(amount(random), random() < 0.5 ? null : pick(random, SAVINGS), date);
  }
  const id = pick(random, SAVINGS);
  return random() < 0.6
    ? transfer(amount(random), null, id, date)
    : transfer(amount(random), id, null, date);
}

/** New, edit or delete. An edit keeps its kind and may change amount, date and places. */
function randomChange(random: Random, movements: readonly Movement[]): Change {
  const editable = movements.filter((m) => m.kind === 'transfer' || m.kind === 'expense');
  const roll = random();
  if (editable.length === 0 || roll < 0.5) {
    return add(randomSpendOrMove(random, random() < 0.5 ? 'transfer' : 'expense'));
  }
  const before = pick(random, editable);
  if (roll < 0.65) return remove(before);
  const other = randomSpendOrMove(random, before.kind as 'transfer' | 'expense');
  return random() < 0.5
    ? edit(before, { amountCents: other.amountCents })
    : edit(before, {
        amountCents: other.amountCents,
        date: other.date,
        fromPocketId: other.fromPocketId,
        toPocketId: other.toPocketId,
      });
}

/** What a place (`null` = free balance) holds: its own sum, independent of domain/ (D1, D3). */
function held(movements: readonly Movement[], place: number | null): number {
  let total = 0;
  for (const m of movements) {
    if (m.date < START) continue;
    const comesIn = m.kind !== 'expense';
    const goesOut = m.kind === 'expense' || m.kind === 'transfer';
    if (comesIn && m.toPocketId === place) total += m.amountCents;
    if (goesOut && m.fromPocketId === place) total -= m.amountCents;
  }
  return total;
}

const without = (movements: readonly Movement[], change: Change) =>
  movements.filter((m) => m.id !== change.before?.id);

function applied(movements: readonly Movement[], change: Change): Movement[] {
  const rest = without(movements, change);
  if (!change.after) return rest;
  return [...rest, movement({ ...change.after, id: change.before?.id ?? nextId++ })];
}

function withSeed(seed: number, check: (random: Random) => void): void {
  try {
    check(mulberry32(seed));
  } catch (error) {
    throw new Error(`seed ${seed}: ${(error as Error).message}`);
  }
}

describe('property tests', () => {
  it('D3: checkChange blocks exactly the places that lose money and end below 0', () => {
    for (let seed = 1; seed <= 1000; seed++) {
      withSeed(seed, (random) => {
        const movements: Movement[] = [opening(int(random, 30) * 500)];
        for (const id of SAVINGS) movements.push(opening(int(random, 10) * 500, id));
        const count = int(random, 8);
        for (let i = 0; i < count; i++) {
          movements.push(randomSpendOrMove(random, random() < 0.5 ? 'transfer' : 'expense'));
        }
        // An empty history too.
        const history = seed % 50 === 0 ? [] : movements;

        const change = randomChange(random, history);
        const isTransfer = (change.after ?? change.before)!.kind === 'transfer';
        const next = applied(history, change);
        const loses = (place: number | null) => held(next, place) < held(history, place);
        const shortSavings = SAVINGS.filter((id) => loses(id) && held(next, id) < 0);
        const freeShort = isTransfer && loses(null) && held(next, null) < 0;

        const problem = checkChange(change, history, POCKETS, START);

        if (problem === null) {
          expect(shortSavings).toEqual([]);
          expect(freeShort).toBe(false);
          return;
        }
        if (problem.type !== 'short') throw new Error(`unexpected ${problem.type}`);
        if (problem.pocketId === null) {
          expect(shortSavings).toEqual([]);
          expect(freeShort).toBe(true);
        } else {
          expect(shortSavings).toContain(problem.pocketId);
        }
        expect(problem.missingCents).toBeGreaterThan(0);
        expect(held(next, problem.pocketId)).toBe(-problem.missingCents);
        expect(problem.availableCents).toBe(held(without(history, change), problem.pocketId));
      });
    }
  });

  it('D3: applying only accepted changes, no savings pocket is ever negative', () => {
    for (let seed = 1; seed <= 300; seed++) {
      withSeed(seed, (random) => {
        let movements: Movement[] = [];
        for (let step = 0; step < 30; step++) {
          const change =
            random() < 0.15
              ? add(salary(amount(random) * 4, pick(random, DATES)))
              : randomChange(random, movements);
          if (checkChange(change, movements, POCKETS, START) !== null) continue;
          movements = applied(movements, change);
          for (const id of SAVINGS) expect(held(movements, id)).toBeGreaterThanOrEqual(0);
        }
      });
    }
  });

  it('R11: pending is never negative and never above the goal', () => {
    for (let seed = 1; seed <= 500; seed++) {
      withSeed(seed, (random) => {
        const current = cycle({
          goalCents: int(random, 20) * 500,
          savingsDone: random() < 0.2,
        });
        const movements: Movement[] = [];
        const count = int(random, 12);
        for (let i = 0; i < count; i++) {
          movements.push(randomSpendOrMove(random, random() < 0.7 ? 'transfer' : 'expense'));
        }
        const net = movements
          .filter((m) => m.kind === 'transfer' && m.date >= current.startDate)
          .reduce((sum, m) => sum + (m.toPocketId === null ? -1 : 1) * m.amountCents, 0);
        const saved = Math.max(0, net);

        const result = cycleSavings([current], movements, POCKETS)!;

        expect(result.pendingCents).toBeGreaterThanOrEqual(0);
        expect(result.pendingCents).toBeLessThanOrEqual(current.goalCents);
        expect(result.savedCents).toBe(saved);
        expect(result.pendingCents).toBe(
          current.savingsDone ? 0 : Math.max(0, current.goalCents - saved),
        );
      });
    }
  });
});

it('R26: an expense can be paid from the open savings pockets, and from the one that pays it', () => {
  const pocket = (id: number, type: Pocket['type'], closedAt: string | null = null): Pocket => ({
    id,
    name: `Pocket ${id}`,
    type,
    closedAt,
    dueDate: null,
    createdAt: '2026-12-01T10:00:00.000Z',
  });
  const closedAt = '2026-12-05T10:00:00.000Z';
  const all = [
    pocket(1, 'fixed'),
    pocket(2, 'savings'),
    pocket(3, 'savings', closedAt),
    pocket(4, 'budget'),
  ];
  const ids = (currentId: number | null) => payingPockets(all, currentId).map(({ id }) => id);

  expect(ids(null)).toEqual([2]);
  expect(ids(3)).toEqual([2, 3]);
  expect(ids(1)).toEqual([2]);
});

describe('R11: what a move will do', () => {
  const now = (movements: Movement[], fields: Partial<Cycle> = {}) => ({
    movements,
    pockets: POCKETS,
    cycles: [cycle(fields)],
    startDate: START,
  });
  const move = (direction: 'in' | 'out', amountCents: number, date = DAY) =>
    moveDraft(LIVRET, direction, { amountCents, date, note: null });

  it('R11: I move 250 € to Livret A → free 850 €, Livret A 250 €, and the goal is not reached', () => {
    expect(moveResult(LIVRET, move('in', 25000), now(afterSalary()))).toEqual({
      freeCents: 85000,
      pocketCents: 25000,
      reachesGoal: false,
    });
  });

  it('only the move that ends what is pending reaches the goal', () => {
    const saved = [...afterSalary(), transfer(25000, null, LIVRET)];
    const reaches = (amountCents: number, list = saved, fields = {}, date = DAY) =>
      moveResult(LIVRET, move('in', amountCents, date), now(list, fields)).reachesGoal;
    expect(reaches(14999)).toBe(false);
    expect(reaches(15000)).toBe(true);
    expect(reaches(15000, saved, {}, START)).toBe(false);
    expect(reaches(15000, saved, { savingsDone: true })).toBe(false);
    expect(reaches(1000, [...saved, transfer(15000, null, LIVRET)])).toBe(false);
  });

  it('a move that does not fit ends below 0', () => {
    const list = [...afterSalary(), opening(10000, LIVRET)];
    expect(moveResult(LIVRET, move('out', 15000), now(list)).pocketCents).toBe(-5000);
    expect(moveResult(LIVRET, move('in', 120000), now(list))).toMatchObject({
      freeCents: -10000,
      reachesGoal: false,
    });
  });

  it('moving in offers what is left to save and round amounts, only if they fit', () => {
    const list = [...afterSalary(), transfer(25000, null, LIVRET)];
    const round = [
      { type: 'round', amountCents: 5000 },
      { type: 'round', amountCents: 10000 },
    ];
    expect(quickMoves(LIVRET, 'in', TODAY, now(list))).toEqual([
      { type: 'goal', amountCents: 15000 },
      ...round,
    ]);
    // 60 € free.
    expect(quickMoves(LIVRET, 'in', TODAY, now([...list, expense(79000)]))).toEqual([round[0]]);
    expect(quickMoves(LIVRET, 'in', TODAY, now(list, { savingsDone: true }))).toEqual(round);
    expect(quickMoves(LIVRET, 'in', TODAY, { ...now([]), cycles: [] })).toEqual([]);
  });

  it('does not offer as "what is left" an amount that would not reach the goal', () => {
    const list = [...afterSalary(), opening(50000, LIVRET), transfer(10000, LIVRET, null)];
    expect(quickMoves(LIVRET, 'in', TODAY, now(list)).map(({ type }) => type)).toEqual([
      'round',
      'round',
    ]);
  });

  it('taking out offers everything in the pocket, once', () => {
    const list = [...afterSalary(), opening(10000, LIVRET)];
    expect(quickMoves(LIVRET, 'out', TODAY, now(list))).toEqual([
      { type: 'all', amountCents: 10000 },
      { type: 'round', amountCents: 5000 },
    ]);
    expect(quickMoves(TRAVEL, 'out', TODAY, now(list))).toEqual([]);
  });

  it('the bar of the goal is never longer than the goal', () => {
    const share = (savedCents: number, goalCents = 40000) =>
      savedShare({ savedCents, goalCents, pendingCents: 0, done: false });
    expect([share(0), share(10000), share(50000), share(0, 0)]).toEqual([0, 0.25, 1, 0]);
  });

  it('the change of a pocket counts this cycle, without its opening balance', () => {
    const list = [
      ...afterSalary(),
      opening(80000, TRAVEL, SALARY_DAY),
      transfer(5000, null, TRAVEL, START),
      transfer(20000, null, TRAVEL),
      expense(6000, TRAVEL),
      transfer(1000, null, LIVRET),
    ];
    expect(pocketChange(TRAVEL, list, [cycle()])).toBe(14000);
    expect(pocketChange(TRAVEL, list, [])).toBe(0);
  });
});
