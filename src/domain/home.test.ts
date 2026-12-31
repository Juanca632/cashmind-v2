/**
 * @jest-environment node
 */
import { homePace, homeSummary, rowsOfCycle, type HomeInput } from './home';
import type { ListRow } from './movementList';
import type { Cycle, FixedPayment, Movement, Pocket, PocketType } from './types';

// Base example of docs/business-rules.md: salary 2 000 €, savings 20 % (goal 400 €), fixed costs 900 €.

const START = '2026-12-04';
const PAYDAY = '2026-12-05';
const DAY = '2026-12-06';

const FIXED = 1;
const LIVRET = 2;
const TRAVEL = 3;
const GIFT = 4;

function pocket(id: number, type: PocketType, name: string): Pocket {
  return { id, name, type, closedAt: null, dueDate: null, createdAt: '2026-12-04T10:00:00.000Z' };
}

const POCKETS: Pocket[] = [
  pocket(FIXED, 'fixed', 'Fixed costs'),
  pocket(LIVRET, 'savings', 'Livret A'),
  pocket(TRAVEL, 'savings', 'Travel'),
  pocket(GIFT, 'budget', 'Birthday gift'),
];

let nextId = 1;

function mv(
  kind: Movement['kind'],
  amountCents: number,
  extra: Partial<Omit<Movement, 'kind' | 'amountCents'>> = {},
): Movement {
  return {
    id: nextId++,
    date: DAY,
    kind,
    amountCents,
    fromPocketId: null,
    toPocketId: null,
    category: kind === 'expense' || kind === 'refund' ? 'other' : null,
    note: null,
    fixedExpenseId: null,
    fixedPaymentId: null,
    budgetId: null,
    cycleId: null,
    ...extra,
  };
}

const expense = (cents: number, extra: Partial<Movement> = {}) => mv('expense', cents, extra);

const move = (
  cents: number,
  from: number | null,
  to: number | null,
  extra: Partial<Movement> = {},
) => mv('transfer', cents, { fromPocketId: from, toPocketId: to, ...extra });

interface CycleData {
  cycle: Cycle;
  movements: Movement[];
}

/** A salary, the money it sets aside for the fixed costs, and the cycle it opens. */
function salary(
  options: {
    id?: number;
    date?: string;
    salaryCents?: number;
    fixedCents?: number;
    goalCents?: number;
    done?: boolean;
  } = {},
): CycleData {
  const {
    id = 1,
    date = PAYDAY,
    salaryCents = 200000,
    fixedCents = 90000,
    goalCents = 40000,
    done = false,
  } = options;
  const pay = mv('salary', salaryCents, { date });
  const movements = [pay];
  if (fixedCents > 0) {
    movements.push(move(fixedCents, null, FIXED, { date, cycleId: id }));
  }
  return {
    cycle: {
      id,
      salaryMovementId: pay.id,
      startDate: date,
      savingsPercent: 20,
      goalCents,
      fixedReservedCents: fixedCents,
      savingsDone: done,
    },
    movements,
  };
}

function home(cycles: CycleData[], movements: Movement[] = [], startDate: string = START) {
  return homeSummary({
    cycles: cycles.map((c) => c.cycle),
    movements: [...cycles.flatMap((c) => c.movements), ...movements],
    pockets: POCKETS,
    startDate,
  });
}

/** The three numbers of R15. */
function numbers(summary: ReturnType<typeof homeSummary>) {
  return [summary.balanceCents, summary.canSpendCents, summary.savings?.pendingCents ?? null];
}

/** Rent and phone paid from the fixed costs pocket. */
const fixedPaid = (date: string = '2026-12-12') => [
  expense(70000, { date, fromPocketId: FIXED, category: 'housing', fixedPaymentId: 1 }),
  expense(20000, { date, fromPocketId: FIXED, category: 'subscriptions', fixedPaymentId: 2 }),
];

describe('R1: the balance works like an account', () => {
  it('R1: balance 0 € → salary 2,000 € → 2,000 € → expense 30 € → 1,970 €', () => {
    expect(home([]).balanceCents).toBe(0);

    const pay = salary({ fixedCents: 0 });
    expect(home([pay]).balanceCents).toBe(200000);
    expect(home([pay], [expense(3000)]).balanceCents).toBe(197000);
  });

  it('R1: an empty app shows 0, no savings, no warning and nothing overspent', () => {
    expect(home([])).toEqual({
      balanceCents: 0,
      canSpendCents: 0,
      overspent: false,
      savings: null,
      savingsPending: false,
      salaryTooLow: false,
    });
  });
});

describe('R2: the current cycle starts with the last salary', () => {
  const rowOn = (date: string): ListRow => ({
    type: 'movement',
    movement: expense(1000, { date }),
  });

  it('R2: salary on 25 Nov → the cycle runs from 25 Nov until the next salary', () => {
    const first = salary({ date: '2026-11-25' });
    const rows = [
      rowOn('2026-12-20'),
      rowOn('2026-12-19'),
      rowOn('2026-11-25'),
      rowOn('2026-11-24'),
    ];

    expect(rowsOfCycle(rows, [first.cycle])).toEqual(rows.slice(0, 3));
  });

  it('R2: the next salary arrives on 20 Dec → 19 Dec belongs to the previous cycle', () => {
    const first = salary({ id: 1, date: '2026-11-25' });
    const second = salary({ id: 2, date: '2026-12-20' });
    const rows = [rowOn('2026-12-20'), rowOn('2026-12-19'), rowOn('2026-11-25')];

    expect(rowsOfCycle(rows, [first.cycle, second.cycle])).toEqual([rows[0]]);
  });

  it('R2: the current cycle is the latest by start date, not by id or position', () => {
    const later = salary({ id: 1, date: '2026-12-20', goalCents: 50000 });
    const earlier = salary({ id: 2, date: '2026-11-25', goalCents: 40000 });
    const rows = [rowOn('2026-12-20'), rowOn('2026-12-19')];

    expect(rowsOfCycle(rows, [later.cycle, earlier.cycle])).toEqual([rows[0]]);
    expect(home([later, earlier]).savings?.goalCents).toBe(50000);
  });

  it('R2: two cycles starting the same day → the highest id is the current one', () => {
    const high = salary({ id: 8, goalCents: 50000 });
    const low = salary({ id: 3, goalCents: 40000 });

    expect(home([high, low]).savings?.goalCents).toBe(50000);
    expect(home([low, high]).savings?.goalCents).toBe(50000);
  });

  it('R2: rows of every type are cut at the start of the cycle, the start date included', () => {
    const payment = (date: string): FixedPayment => ({
      id: 1,
      fixedExpenseId: 1,
      dueDate: date,
      date,
      plannedCents: 70000,
      amountCents: 70000,
      category: 'housing',
      note: null,
    });
    const inside: ListRow[] = [
      { type: 'payment', payment: payment(PAYDAY) },
      rowOn(PAYDAY),
      { type: 'setAside', cycleId: 1, date: PAYDAY, amountCents: 90000 },
    ];
    const before: ListRow[] = [
      { type: 'payment', payment: payment(START) },
      rowOn(START),
      { type: 'setAside', cycleId: 2, date: START, amountCents: 90000 },
    ];

    expect(rowsOfCycle([...inside, ...before], [salary().cycle])).toEqual(inside);
  });

  it('R2: a payment row is placed by its real date, not its due date', () => {
    const row: ListRow = {
      type: 'payment',
      payment: {
        id: 1,
        fixedExpenseId: 1,
        dueDate: START,
        date: PAYDAY,
        plannedCents: 70000,
        amountCents: 70000,
        category: 'housing',
        note: null,
      },
    };

    expect(rowsOfCycle([row], [salary().cycle])).toEqual([row]);
  });

  it('R2: before the first salary every row is listed, in the order it came', () => {
    const rows = [rowOn('2026-11-01'), rowOn('2026-12-20'), rowOn('2026-12-05')];

    expect(rowsOfCycle(rows, [])).toEqual(rows);
  });

  it('R2: no rows → an empty list', () => {
    expect(rowsOfCycle([], [salary().cycle])).toEqual([]);
    expect(rowsOfCycle([], [])).toEqual([]);
  });
});

describe('R6: can spend = free balance − pending savings', () => {
  it('R6: salary arrives: free balance 2,000 − 900 = 1,100 €, pending 400 € → can spend 700 €', () => {
    const summary = home([salary()]);

    expect(summary.balanceCents).toBe(200000);
    expect(summary.canSpendCents).toBe(70000);
    expect(summary.savings).toEqual({
      goalCents: 40000,
      savedCents: 0,
      pendingCents: 40000,
      done: false,
    });
    expect(summary.overspent).toBe(false);
    expect(summary.salaryTooLow).toBe(false);
  });

  it('R6: before the first salary nothing is pending: can spend is all the free balance', () => {
    const summary = home([], [mv('opening', 120000), mv('opening', 60000, { toPocketId: LIVRET })]);

    expect(summary.balanceCents).toBe(180000);
    expect(summary.canSpendCents).toBe(120000);
    expect(summary.savings).toBeNull();
    expect(summary.salaryTooLow).toBe(false);
  });

  it('R6: before the first salary, a negative free balance is overspent', () => {
    const summary = home([], [expense(5000)]);

    expect(summary.balanceCents).toBe(-5000);
    expect(summary.canSpendCents).toBe(-5000);
    expect(summary.overspent).toBe(true);
  });

  it('R6: exactly 0 € to spend is not overspent', () => {
    const summary = home([salary()], [expense(70000)]);

    expect(summary.canSpendCents).toBe(0);
    expect(summary.overspent).toBe(false);
  });

  it('R6: negative only because of what is still to save: 300 € free, 400 € to save → −100 €', () => {
    const summary = home([salary()], [expense(80000)]);

    expect(summary.canSpendCents).toBe(-10000);
    expect(summary.overspent).toBe(true);
    expect(summary.savings?.pendingCents).toBe(40000);
  });

  it('R6: the same after "Done for this cycle" → can spend 300 €', () => {
    const summary = home([salary({ done: true })], [expense(80000)]);

    expect(summary.canSpendCents).toBe(30000);
    expect(summary.overspent).toBe(false);
  });

  it('R6: a large negative amount is exact to the cent (−12,345.67 €)', () => {
    const summary = home([salary()], [expense(1304567)]);

    expect(summary.canSpendCents).toBe(-1234567);
    expect(summary.balanceCents).toBe(-1104567);
  });
});

describe('R7: a normal expense lowers what I can spend', () => {
  it('R7: restaurant 30 € → can spend 700 → 670 €, balance 1,970 €', () => {
    const summary = home([salary()], [expense(3000, { category: 'eating_out' })]);

    expect(numbers(summary)).toEqual([197000, 67000, 40000]);
  });
});

describe('R8: what is left carries over', () => {
  const NEXT = '2027-01-05';
  const first = () => salary({ id: 1 });
  const second = () => salary({ id: 2, date: NEXT });
  const saved = () => move(40000, null, LIVRET, { date: '2026-12-13' });

  it('R8: 150 € left → new cycle: 150 + (2,000 − 900 − 400) = 850 €', () => {
    const before = [saved(), ...fixedPaid(), expense(55000)];
    const old = first();
    expect(home([old], before).canSpendCents).toBe(15000);

    const summary = home([old, second()], before);

    expect(summary.canSpendCents).toBe(85000);
    expect(summary.savings).toEqual({
      goalCents: 40000,
      savedCents: 0,
      pendingCents: 40000,
      done: false,
    });
  });

  it('R8: overspent by 100 € → new cycle: −100 + (2,000 − 900 − 400) = 600 €, goal still 400 €', () => {
    const before = [saved(), ...fixedPaid(), expense(80000)];
    const old = first();
    expect(home([old], before).canSpendCents).toBe(-10000);

    const summary = home([old, second()], before);

    expect(summary.canSpendCents).toBe(60000);
    expect(summary.savings?.goalCents).toBe(40000);
    expect(summary.savings?.pendingCents).toBe(40000);
    expect(summary.overspent).toBe(false);
  });

  it('R8: "Done" in the previous cycle does not carry over to the new one', () => {
    const old = salary({ id: 1, done: true });
    const before = [...fixedPaid(), expense(95000)];

    const summary = home([old, second()], before);

    expect(summary.canSpendCents).toBe(85000);
    expect(summary.savings?.done).toBe(false);
    expect(summary.savings?.pendingCents).toBe(40000);
  });
});

describe('R11: still to save', () => {
  it('R11: the reminder lasts while something is pending: not after "Done" or the goal', () => {
    const pending = (cycle: CycleData, saved: number) =>
      home([cycle], [move(saved, null, LIVRET)]).savingsPending;

    expect(pending(salary(), 25000)).toBe(true);
    expect(pending(salary(), 39999)).toBe(true);
    expect(pending(salary(), 40000)).toBe(false);
    expect(pending(salary({ done: true }), 25000)).toBe(false);
  });

  it('R11: 250 € to Livret A → pending 150 €, can spend stays 700 €, balance the same', () => {
    const summary = home([salary()], [move(25000, null, LIVRET)]);

    expect(numbers(summary)).toEqual([200000, 70000, 15000]);
    expect(summary.savings?.savedCents).toBe(25000);
  });

  it('R11: then "Done" → pending 0 → can spend 850 €', () => {
    const summary = home([salary({ done: true })], [move(25000, null, LIVRET)]);

    expect(numbers(summary)).toEqual([200000, 85000, 0]);
    expect(summary.savings).toEqual({
      goalCents: 40000,
      savedCents: 25000,
      pendingCents: 0,
      done: true,
    });
  });

  it('R11: saving 500 € instead → free 600 €, pending 0 → can spend 600 €', () => {
    const summary = home([salary()], [move(50000, null, LIVRET)]);

    expect(numbers(summary)).toEqual([200000, 60000, 0]);
    expect(summary.savings?.savedCents).toBe(50000);
  });

  it('R11: save 400 € and take out 300 € → 300 € are missing again', () => {
    const summary = home([salary()], [move(40000, null, LIVRET), move(30000, LIVRET, null)]);

    expect(summary.savings?.savedCents).toBe(10000);
    expect(summary.savings?.pendingCents).toBe(30000);
    expect(summary.canSpendCents).toBe(70000);
  });

  it('R11: 400 € into Travel → pending 0; then 600 € out of old Livret A → pending 400 €', () => {
    const old = mv('opening', 60000, { date: START, toPocketId: LIVRET });
    const intoTravel = move(40000, null, TRAVEL);
    const pay = salary();
    expect(home([pay], [old, intoTravel]).savings?.pendingCents).toBe(0);

    const summary = home([pay], [old, intoTravel, move(60000, LIVRET, null)]);

    expect(summary.savings?.savedCents).toBe(0);
    expect(summary.savings?.pendingCents).toBe(40000);
    expect(summary.canSpendCents).toBe(90000);
  });

  it('R11: taking out savings after "Done" leaves nothing pending', () => {
    const old = mv('opening', 60000, { date: START, toPocketId: LIVRET });
    const summary = home([salary({ done: true })], [old, move(60000, LIVRET, null)]);

    expect(summary.savings?.pendingCents).toBe(0);
    expect(summary.canSpendCents).toBe(170000);
  });

  it('R11: a transfer on the start date of the cycle counts, one the day before does not', () => {
    const summary = home(
      [salary()],
      [
        mv('opening', 100000, { date: START }),
        move(10000, null, LIVRET, { date: START }),
        move(25000, null, LIVRET, { date: PAYDAY }),
      ],
    );

    expect(summary.savings?.savedCents).toBe(25000);
    expect(summary.savings?.pendingCents).toBe(15000);
  });

  it('R11: moving from one savings pocket to another is not saving', () => {
    const old = mv('opening', 60000, { date: START, toPocketId: LIVRET });
    const summary = home([salary()], [old, move(60000, LIVRET, TRAVEL)]);

    expect(summary.savings?.savedCents).toBe(0);
    expect(summary.savings?.pendingCents).toBe(40000);
  });

  it('R11: money moved to a budget pocket is not saving', () => {
    const summary = home([salary()], [move(6000, null, GIFT)]);

    expect(numbers(summary)).toEqual([200000, 64000, 40000]);
  });

  it('R11: an expense paid from a savings pocket is not taking out savings', () => {
    const summary = home(
      [salary()],
      [move(40000, null, TRAVEL), expense(30000, { fromPocketId: TRAVEL })],
    );

    expect(numbers(summary)).toEqual([170000, 70000, 0]);
    expect(summary.savings?.savedCents).toBe(40000);
  });

  it('R11: savings into a pocket that is now closed still count', () => {
    const pay = salary();
    const summary = homeSummary({
      cycles: [pay.cycle],
      movements: [...pay.movements, move(25000, null, LIVRET), move(25000, LIVRET, null)],
      pockets: POCKETS.map((p) =>
        p.id === LIVRET ? { ...p, closedAt: '2026-12-07T10:00:00.000Z' } : p,
      ),
      startDate: START,
    });

    expect(summary.savings?.savedCents).toBe(0);
    expect(summary.savings?.pendingCents).toBe(40000);
    expect(summary.canSpendCents).toBe(70000);
  });
});

describe('R13: other income and refunds do not change the goal', () => {
  it('R13: a game sold for 50 € → can spend +50 €, goal still 400 €', () => {
    const summary = home([salary()], [mv('other_income', 5000)]);

    expect(numbers(summary)).toEqual([205000, 75000, 40000]);
    expect(summary.savings?.goalCents).toBe(40000);
  });

  it('R13: a refund of 30 € → can spend +30 €', () => {
    const summary = home([salary()], [mv('refund', 3000)]);

    expect(numbers(summary)).toEqual([203000, 73000, 40000]);
    expect(summary.savings?.goalCents).toBe(40000);
  });
});

describe('R15: the three numbers', () => {
  it('R15: balance 1,100 € · you can spend 700 € · 400 € still to save', () => {
    const summary = home([salary()], fixedPaid());

    expect(numbers(summary)).toEqual([110000, 70000, 40000]);
  });

  it('R15: a fixed cost paid automatically lowers the balance, not what I can spend', () => {
    const summary = home(
      [salary()],
      [expense(70000, { fromPocketId: FIXED, category: 'housing', fixedPaymentId: 1 })],
    );

    expect(numbers(summary)).toEqual([130000, 70000, 40000]);
  });

  it('R15: a movement dated in a previous cycle changes the numbers', () => {
    const old = salary({ id: 1, date: '2026-11-05', fixedCents: 0, done: true });
    const current = salary({ id: 2, fixedCents: 0 });
    const late = expense(3000, { date: '2026-11-20' });

    const summary = home([old, current], [late], '2026-11-04');

    expect(numbers(summary)).toEqual([397000, 357000, 40000]);
  });

  it('R15: a goal of 0 € → 0 € still to save', () => {
    const summary = home([salary({ goalCents: 0 })]);

    expect(numbers(summary)).toEqual([200000, 110000, 0]);
    expect(summary.savings?.goalCents).toBe(0);
  });
});

describe('R24: capped goal and salary too low', () => {
  it('R24: salary 1,100 €, fixed 900 €, goal 200 € → can spend 0 €, no red, no warning', () => {
    const summary = home([salary({ salaryCents: 110000, goalCents: 20000 })]);

    expect(numbers(summary)).toEqual([110000, 0, 20000]);
    expect(summary.overspent).toBe(false);
    expect(summary.salaryTooLow).toBe(false);
  });

  it('R24: salary 800 € → goal 0 €, can spend −100 € and the warning', () => {
    const summary = home([salary({ salaryCents: 80000, goalCents: 0 })]);

    expect(numbers(summary)).toEqual([80000, -10000, 0]);
    expect(summary.savings?.goalCents).toBe(0);
    expect(summary.overspent).toBe(true);
    expect(summary.salaryTooLow).toBe(true);
  });

  it('R24: 150 € left from before, salary 800 € → can spend 50 €, not red, warning stays', () => {
    const old = salary({ id: 1, date: '2026-11-05', done: true });
    const current = salary({ id: 2, salaryCents: 80000, goalCents: 0 });
    const before = [...fixedPaid('2026-11-12'), expense(95000, { date: '2026-11-20' })];

    const summary = home([old, current], before, '2026-11-04');

    expect(summary.canSpendCents).toBe(5000);
    expect(summary.overspent).toBe(false);
    expect(summary.salaryTooLow).toBe(true);
  });

  it('R24: a salary exactly equal to the fixed costs covers them', () => {
    const summary = home([salary({ salaryCents: 90000, goalCents: 0 })]);

    expect(summary.canSpendCents).toBe(0);
    expect(summary.salaryTooLow).toBe(false);
  });

  it('R24: the warning is about the current cycle, not an older one', () => {
    const low = (id: number, date: string) =>
      salary({ id, date, salaryCents: 80000, goalCents: 0 });
    const fine = (id: number, date: string) => salary({ id, date });

    expect(home([low(1, '2026-11-05'), fine(2, PAYDAY)], [], '2026-11-04').salaryTooLow).toBe(
      false,
    );
    expect(home([fine(1, '2026-11-05'), low(2, PAYDAY)], [], '2026-11-04').salaryTooLow).toBe(true);
  });

  it('R24: other income does not make up for a salary that is too low', () => {
    const summary = home(
      [salary({ salaryCents: 80000, goalCents: 0 })],
      [mv('other_income', 50000)],
    );

    expect(summary.salaryTooLow).toBe(true);
    expect(summary.canSpendCents).toBe(40000);
  });

  it('R24: a fixed cost added during the cycle does not change the warning', () => {
    const summary = home(
      [salary({ salaryCents: 100000, goalCents: 10000 })],
      [move(30000, null, FIXED, { fixedExpenseId: 3 })],
    );

    expect(summary.salaryTooLow).toBe(false);
    expect(summary.canSpendCents).toBe(-30000);
  });
});

describe('Edge cases', () => {
  it('Edge: fixed costs + goal > salary → the capped goal is used and nothing is left to spend', () => {
    const summary = home([salary({ salaryCents: 120000, goalCents: 30000 })]);

    expect(numbers(summary)).toEqual([120000, 0, 30000]);
    expect(summary.salaryTooLow).toBe(false);
  });

  it('Edge: I spend more than I can spend: 750 € → can spend −50 €, the expense counts', () => {
    const summary = home([salary()], [expense(75000)]);

    expect(numbers(summary)).toEqual([125000, -5000, 40000]);
    expect(summary.overspent).toBe(true);
    expect(summary.salaryTooLow).toBe(false);
  });
});

describe('D1: only movements from the start date count', () => {
  it('D1: imported history before the start date does not change the numbers', () => {
    const history = [
      expense(5000, { date: '2026-11-10' }),
      mv('salary', 200000, { date: '2026-11-05' }),
      mv('other_income', 1000, { date: '2026-11-20' }),
      mv('refund', 700, { date: '2026-12-03' }),
    ];

    const summary = home([salary()], history);

    expect(numbers(summary)).toEqual([200000, 70000, 40000]);
  });

  it('D1: a movement on the start date counts, the day before does not', () => {
    const summary = home(
      [],
      [
        mv('opening', 100000, { date: START }),
        expense(2000, { date: START }),
        expense(5000, { date: '2026-12-03' }),
      ],
    );

    expect(summary.balanceCents).toBe(98000);
    expect(summary.canSpendCents).toBe(98000);
  });

  it('D1: the start date of the input decides, not the start of the cycle', () => {
    const summary = home([salary()], [expense(3000, { date: START })]);

    expect(numbers(summary)).toEqual([197000, 67000, 40000]);
  });
});

describe('D3: movement direction', () => {
  const pay = () => mv('salary', 200000);
  const setAside = () => move(90000, null, FIXED);
  const rent = () => expense(70000, { fromPocketId: FIXED });

  it('D3: salary 2,000 € into the free balance → balance 2,000 €, free 2,000 €', () => {
    const summary = home([], [pay()]);

    expect(summary.balanceCents).toBe(200000);
    expect(summary.canSpendCents).toBe(200000);
  });

  it('D3: transfer 900 € to fixed costs → balance 2,000 €, free 1,100 €', () => {
    const summary = home([], [pay(), setAside()]);

    expect(summary.balanceCents).toBe(200000);
    expect(summary.canSpendCents).toBe(110000);
  });

  it('D3: rent 700 € from the pocket → balance 1,300 €, free 1,100 €', () => {
    const summary = home([], [pay(), setAside(), rent()]);

    expect(summary.balanceCents).toBe(130000);
    expect(summary.canSpendCents).toBe(110000);
  });

  it('D3: budget 60 €, gift 80 € → 60 € from the budget + 20 € from free (free −20 €)', () => {
    const summary = home(
      [],
      [
        mv('opening', 6000),
        move(6000, null, GIFT),
        expense(6000, { fromPocketId: GIFT }),
        expense(2000),
      ],
    );

    expect(summary.balanceCents).toBe(-2000);
    expect(summary.canSpendCents).toBe(-2000);
    expect(summary.overspent).toBe(true);
  });

  it('D3: a negative pocket is not hidden: it lowers the balance, not the free balance', () => {
    const summary = home([], [mv('opening', 10000), expense(3000, { fromPocketId: GIFT })]);

    expect(summary.balanceCents).toBe(7000);
    expect(summary.canSpendCents).toBe(10000);
  });
});

// ---------------------------------------------------------------------------------------------
// Property-style tests
// ---------------------------------------------------------------------------------------------

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Valid data: savings pockets never go below 0, nor does a transfer take more than is free. */
function randomData(seed: number): HomeInput {
  const random = mulberry32(seed);
  const int = (min: number, max: number) => min + Math.floor(random() * (max - min + 1));
  const chance = (p: number) => random() < p;

  const cycles: Cycle[] = [];
  const movements: Movement[] = [];
  const held = new Map<number, number>();
  let free = 0;
  let date = START;
  let id = 1;

  const add = (movement: Movement) => {
    movements.push(movement);
    for (const [place, sign] of [
      [movement.fromPocketId, -1],
      [movement.toPocketId, 1],
    ] as const) {
      // An expense has no destination and income has no origin: that side is outside.
      if (sign === 1 && movement.kind === 'expense') continue;
      if (sign === -1 && movement.kind !== 'expense' && movement.kind !== 'transfer') continue;
      if (place === null) free += sign * movement.amountCents;
      else held.set(place, (held.get(place) ?? 0) + sign * movement.amountCents);
    }
  };

  // D1: history before the start date.
  for (let i = int(0, 3); i > 0; i--) {
    movements.push(
      mv(chance(0.5) ? 'expense' : 'other_income', int(1, 50000), {
        date: addDays(START, -int(1, 60)),
      }),
    );
  }
  for (const place of [null, LIVRET, TRAVEL]) {
    if (chance(0.7)) add(mv('opening', int(1, 100000), { date, toPocketId: place }));
  }

  for (let step = int(0, 40); step > 0; step--) {
    date = addDays(date, int(0, 3));
    const roll = int(0, 9);
    const savings = chance(0.5) ? LIVRET : TRAVEL;
    const inPocket = held.get(savings) ?? 0;

    if (roll === 0 && cycles.length < 5) {
      const data = salary({
        id: id++,
        date,
        salaryCents: int(50000, 300000),
        fixedCents: chance(0.2) ? 0 : int(1, 120000),
        goalCents: chance(0.2) ? 0 : int(1, 80000),
        done: chance(0.3),
      });
      cycles.push(data.cycle);
      data.movements.forEach(add);
    } else if (roll <= 2 && free > 0) {
      add(move(int(1, free), null, savings, { date }));
    } else if (roll === 3 && inPocket > 0) {
      add(move(int(1, inPocket), savings, null, { date }));
    } else if (roll === 4 && inPocket > 0) {
      add(expense(int(1, inPocket), { date, fromPocketId: savings }));
    } else if (roll === 5 && (held.get(FIXED) ?? 0) > 0) {
      add(expense(int(1, held.get(FIXED)!), { date, fromPocketId: FIXED }));
    } else if (roll === 6) {
      add(mv(chance(0.5) ? 'refund' : 'other_income', int(1, 30000), { date }));
    } else {
      add(expense(int(1, 60000), { date }));
    }
  }

  const shuffle = <T>(list: T[]) => {
    for (let i = list.length - 1; i > 0; i--) {
      const j = int(0, i);
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  };

  return {
    cycles: shuffle(cycles),
    movements: shuffle(movements),
    pockets: POCKETS,
    startDate: START,
  };
}

function latestCycle(cycles: readonly Cycle[]): Cycle | undefined {
  return [...cycles].sort((a, b) => a.startDate.localeCompare(b.startDate) || a.id - b.id).pop();
}

function forSeeds(check: (seed: number) => void) {
  for (let seed = 1; seed <= 500; seed++) {
    try {
      check(seed);
    } catch (error) {
      throw new Error(`Failed with seed ${seed}: ${(error as Error).message}`);
    }
  }
}

describe('properties', () => {
  it('R9, R6: balance = can spend + still to save + the money in all pockets', () => {
    forSeeds((seed) => {
      const input = randomData(seed);
      const counted = input.movements.filter((m) => m.date >= input.startDate);
      const pocketMoney = counted.reduce(
        (sum, m) =>
          sum +
          (m.toPocketId !== null ? m.amountCents : 0) -
          (m.fromPocketId !== null ? m.amountCents : 0),
        0,
      );

      const summary = homeSummary(input);

      expect(summary.canSpendCents + (summary.savings?.pendingCents ?? 0) + pocketMoney).toBe(
        summary.balanceCents,
      );
    });
  });

  it('R1, D1, D3: the balance is what came in minus what went out since the start date', () => {
    forSeeds((seed) => {
      const input = randomData(seed);
      const expected = input.movements
        .filter((m) => m.date >= input.startDate && m.kind !== 'transfer')
        .reduce((sum, m) => sum + (m.kind === 'expense' ? -m.amountCents : m.amountCents), 0);

      expect(homeSummary(input).balanceCents).toBe(expected);
    });
  });

  it('R11: pending = goal − net saved in the current cycle, never below 0, 0 when done', () => {
    forSeeds((seed) => {
      const input = randomData(seed);
      const cycle = latestCycle(input.cycles);
      const { savings } = homeSummary(input);
      if (!cycle) {
        expect(savings).toBeNull();
        return;
      }
      const isSavings = (id: number | null) => id === LIVRET || id === TRAVEL;
      const net = input.movements
        .filter((m) => m.kind === 'transfer' && m.date >= cycle.startDate)
        .reduce((sum, m) => {
          if (m.fromPocketId === null && isSavings(m.toPocketId)) return sum + m.amountCents;
          if (m.toPocketId === null && isSavings(m.fromPocketId)) return sum - m.amountCents;
          return sum;
        }, 0);
      const saved = Math.max(0, net);

      expect(savings).toEqual({
        goalCents: cycle.goalCents,
        savedCents: saved,
        pendingCents: cycle.savingsDone ? 0 : Math.max(0, cycle.goalCents - saved),
        done: cycle.savingsDone,
      });
    });
  });

  it('R6, R24: overspent exactly when can spend < 0; too low exactly when salary < fixed', () => {
    forSeeds((seed) => {
      const input = randomData(seed);
      const cycle = latestCycle(input.cycles);
      const pay = input.movements.find((m) => m.id === cycle?.salaryMovementId);

      const summary = homeSummary(input);

      expect(summary.overspent).toBe(summary.canSpendCents < 0);
      expect(summary.salaryTooLow).toBe(
        cycle !== undefined && pay!.amountCents < cycle.fixedReservedCents,
      );
    });
  });

  it('R2: rowsOfCycle is exactly the rows from the current cycle start, in the same order', () => {
    forSeeds((seed) => {
      const input = randomData(seed);
      const cycle = latestCycle(input.cycles);
      const rows: ListRow[] = input.movements.map((movement) => ({ type: 'movement', movement }));

      const expected = cycle
        ? rows.filter((r) => r.type === 'movement' && r.movement.date >= cycle.startDate)
        : rows;

      expect(rowsOfCycle(rows, input.cycles)).toEqual(expected);
    });
  });
});

describe('R20: the pace of the current cycle', () => {
  const pace = (cycles: CycleData[], movements: Movement[], today: string) =>
    homePace({
      cycles: cycles.map((c) => c.cycle),
      movements: [...cycles.flatMap((c) => c.movements), ...movements],
      canSpendCents: 31000,
      today,
    });

  it('there is none before the first salary', () => {
    expect(pace([], [expense(1000)], '2026-12-08')).toBeNull();
  });

  it('there is none when the date of the phone is before the salary', () => {
    expect(pace([salary()], [], '2026-12-04')).toBeNull();
    expect(pace([salary()], [], PAYDAY)?.dayNumber).toBe(1);
  });

  it('a new salary starts again at 0 €', () => {
    const before = salary({ id: 1, date: '2026-11-05' });
    const now = salary({ id: 2, date: PAYDAY });
    const movements = [expense(5000, { date: '2026-12-04' }), expense(2000, { date: DAY })];
    expect(pace([now, before], movements, DAY)).toMatchObject({
      estimatedEnd: '2027-01-05',
      dayNumber: 2,
      spentCents: 2000,
      lineEndCents: 33000,
    });
  });
});
