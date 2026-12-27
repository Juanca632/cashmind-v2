/**
 * @jest-environment node
 */
import {
  dueTotal,
  duePayments,
  nextPaymentDate,
  paymentDayFor,
  paymentExpense,
  paymentMovements,
  settlePayments as settle,
  unusedReserves,
  type Allocation,
  type Reserve,
} from './fixedPayments';
import type { FixedExpense, FixedPayment, IsoDate, MovementDraft } from './types';

// Base example of docs/business-rules.md: salary 2 000 €, fixed costs 900 €
// (rent 700 € on day 5 + phone 200 € on day 12).
const FIXED_POCKET = 1;
const RENT = 10;
const PHONE = 11;
const GYM = 12;

type CostInput = Pick<FixedExpense, 'nextDate' | 'frequency' | 'paymentDay' | 'active'>;

function cost(over: Partial<CostInput> = {}): CostInput {
  return { nextDate: '2026-12-05', frequency: 'monthly', paymentDay: 5, active: true, ...over };
}

let nextReserveId = 1;
function reserve(date: IsoDate, amountCents: number, fixedExpenseId = RENT): Reserve {
  return { id: nextReserveId++, date, amountCents, fixedExpenseId };
}

/** Without the reserve that each payment used, which has its own tests. */
function settlePayments(reserves: readonly Reserve[], payments: readonly FixedPayment[]) {
  return settle(reserves, payments).map(({ reserveId: _reserveId, ...parts }) => parts);
}

type Parts = Omit<Allocation, 'reserveId'>;

/** A payment: the real date is the due date and the real amount is the planned one, unless given. */
function payment(
  id: number,
  date: IsoDate,
  plannedCents: number,
  over: Partial<FixedPayment> = {},
): FixedPayment {
  return {
    id,
    fixedExpenseId: RENT,
    dueDate: date,
    date,
    plannedCents,
    amountCents: plannedCents,
    category: 'housing',
    note: null,
    ...over,
  };
}

function allocation(
  paymentId: number,
  fromPocketCents: number,
  fromFreeCents: number,
  releasedCents = 0,
): Parts {
  return { paymentId, fromPocketCents, fromFreeCents, releasedCents };
}

/** The order of the returned allocations is not part of the contract. */
function byPayment(allocations: readonly Parts[]): Parts[] {
  return [...allocations].sort((a, b) => a.paymentId - b.paymentId);
}

/**
 * D3: balances just add up the movements. Records the salary into the free balance, each reserve
 * as a transfer to the fixed costs pocket (R4) and the movements of every payment.
 */
function ledger(
  incomeCents: number,
  reserves: readonly Reserve[],
  payments: readonly FixedPayment[],
) {
  const allocations = settlePayments(reserves, payments);
  const drafts: Pick<MovementDraft, 'kind' | 'amountCents' | 'fromPocketId' | 'toPocketId'>[] = [
    { kind: 'salary', amountCents: incomeCents, fromPocketId: null, toPocketId: null },
    ...reserves.map((r) => ({
      kind: 'transfer' as const,
      amountCents: r.amountCents,
      fromPocketId: null,
      toPocketId: FIXED_POCKET,
    })),
    ...payments.flatMap((p) => {
      const found = allocations.find((a) => a.paymentId === p.id);
      if (!found) throw new Error(`No allocation for payment ${p.id}`);
      return paymentMovements(p, { ...found, reserveId: null }, FIXED_POCKET);
    }),
  ];

  let total = 0;
  let free = 0;
  let pocket = 0;
  for (const m of drafts) {
    if (m.kind === 'salary') {
      total += m.amountCents;
      free += m.amountCents;
      continue;
    }
    if (m.kind === 'expense') total -= m.amountCents;
    if (m.fromPocketId === null) free -= m.amountCents;
    else if (m.fromPocketId === FIXED_POCKET) pocket -= m.amountCents;
    else throw new Error(`Unknown pocket ${m.fromPocketId}`);
    if (m.kind === 'transfer') {
      if (m.toPocketId === null) free += m.amountCents;
      else if (m.toPocketId === FIXED_POCKET) pocket += m.amountCents;
      else throw new Error(`Unknown pocket ${m.toPocketId}`);
    }
  }
  return { total, free, pocket };
}

const pad = (n: number) => String(n).padStart(2, '0');

/** The day `paymentDay` of the month `offset` months after January of `year`, or its last day. */
function dayOfMonth(year: number, offset: number, paymentDay: number): IsoDate {
  const lastDay = new Date(Date.UTC(year, offset + 1, 0));
  const day = Math.min(paymentDay, lastDay.getUTCDate());
  return `${lastDay.getUTCFullYear()}-${pad(lastDay.getUTCMonth() + 1)}-${pad(day)}`;
}

describe('nextPaymentDate', () => {
  it('R17: rent on the 31st: 31 Jan → 28 Feb → 31 Mar', () => {
    const february = nextPaymentDate('2027-01-31', 'monthly', 31);
    expect(february).toBe('2027-02-28');
    expect(nextPaymentDate(february, 'monthly', 31)).toBe('2027-03-31');
  });

  it.each([
    ['2028-01-31', 31, '2028-02-29'],
    ['2028-02-29', 31, '2028-03-31'],
    ['2028-01-30', 30, '2028-02-29'],
    ['2028-01-29', 29, '2028-02-29'],
    ['2027-01-29', 29, '2027-02-28'],
    ['2000-01-31', 31, '2000-02-29'],
    ['2100-01-31', 31, '2100-02-28'],
  ])('R17: leap years: %s (day %i) → %s', (date, paymentDay, expected) => {
    expect(nextPaymentDate(date, 'monthly', paymentDay)).toBe(expected);
  });

  it.each([
    ['2027-03-31', 31, '2027-04-30'],
    ['2027-04-30', 31, '2027-05-31'],
    ['2027-05-31', 31, '2027-06-30'],
    ['2027-08-31', 31, '2027-09-30'],
    ['2027-04-30', 30, '2027-05-30'],
    ['2027-07-31', 31, '2027-08-31'],
  ])('R17: 30- and 31-day months: %s (day %i) → %s', (date, paymentDay, expected) => {
    expect(nextPaymentDate(date, 'monthly', paymentDay)).toBe(expected);
  });

  it.each([
    ['2026-12-05', 5, '2027-01-05'],
    ['2026-12-31', 31, '2027-01-31'],
    ['2026-11-30', 31, '2026-12-31'],
  ])('R17: change of year: %s (day %i) → %s', (date, paymentDay, expected) => {
    expect(nextPaymentDate(date, 'monthly', paymentDay)).toBe(expected);
  });

  it.each([31, 30, 29])('R17: 24 months in a row from day %i never lose the day', (paymentDay) => {
    let date = dayOfMonth(2027, 0, paymentDay);
    const dates: IsoDate[] = [];
    const expected: IsoDate[] = [];
    for (let month = 1; month <= 24; month++) {
      date = nextPaymentDate(date, 'monthly', paymentDay);
      dates.push(date);
      expected.push(dayOfMonth(2027, month, paymentDay));
    }
    expect(dates).toEqual(expected);
  });

  it.each([
    ['2026-12-05', '2027-01-02'],
    ['2027-02-15', '2027-03-15'],
    ['2028-02-15', '2028-03-14'],
    ['2027-03-20', '2027-04-17'],
    ['2027-10-20', '2027-11-17'],
    ['2027-01-31', '2027-02-28'],
  ])('R17: every 4 weeks: %s + 28 days = %s, whatever the payment day', (date, expected) => {
    for (const paymentDay of [1, 5, 15, 31]) {
      expect(nextPaymentDate(date, 'every_4_weeks', paymentDay)).toBe(expected);
    }
  });
});

describe('duePayments', () => {
  it('R17: due today: one payment, and the next one is a month later', () => {
    expect(duePayments(cost(), '2026-12-05')).toEqual({
      dates: ['2026-12-05'],
      nextDate: '2027-01-05',
    });
  });

  it('R17: due tomorrow: nothing yet, and the next date does not move', () => {
    expect(duePayments(cost(), '2026-12-04')).toEqual({ dates: [], nextDate: '2026-12-05' });
  });

  it('R17: several months late on the 31st: every date, oldest first, keeping the day', () => {
    const late = cost({ nextDate: '2026-10-31', paymentDay: 31 });
    expect(duePayments(late, '2027-03-15')).toEqual({
      dates: ['2026-10-31', '2026-11-30', '2026-12-31', '2027-01-31', '2027-02-28'],
      nextDate: '2027-03-31',
    });
  });

  it('R17: a next date in a short month goes back to its day', () => {
    const short = cost({ nextDate: '2027-02-28', paymentDay: 31 });
    expect(duePayments(short, '2027-03-31')).toEqual({
      dates: ['2027-02-28', '2027-03-31'],
      nextDate: '2027-04-30',
    });
  });

  it('R17: gym every 4 weeks falls twice between two salaries', () => {
    const gym = cost({ nextDate: '2027-01-02', frequency: 'every_4_weeks', paymentDay: 2 });
    expect(duePayments(gym, '2027-01-31')).toEqual({
      dates: ['2027-01-02', '2027-01-30'],
      nextDate: '2027-02-27',
    });
  });

  it('R17: once the due payments are recorded, they are not due again', () => {
    const first = duePayments(cost(), '2026-12-15');
    expect(duePayments(cost({ nextDate: first.nextDate }), '2026-12-15')).toEqual({
      dates: [],
      nextDate: '2027-01-05',
    });
  });

  it('R17: a cancelled cost owes nothing and keeps its next date', () => {
    const cancelled = cost({ nextDate: '2026-09-05', active: false });
    expect(duePayments(cancelled, '2026-12-15')).toEqual({ dates: [], nextDate: '2026-09-05' });
  });

  it('R18: start date 4 Dec, set up on 15 Dec: the past payments are generated', () => {
    expect(duePayments(cost(), '2026-12-15')).toEqual({
      dates: ['2026-12-05'],
      nextDate: '2027-01-05',
    });
    expect(duePayments(cost({ nextDate: '2026-12-12', paymentDay: 12 }), '2026-12-15')).toEqual({
      dates: ['2026-12-12'],
      nextDate: '2027-01-12',
    });
  });

  it('R18: a next payment on the start date itself is generated too', () => {
    const onStart = cost({ nextDate: '2026-12-04', paymentDay: 4 });
    expect(duePayments(onStart, '2026-12-04')).toEqual({
      dates: ['2026-12-04'],
      nextDate: '2027-01-04',
    });
  });
});

describe('duePayments with dates already paid (R17)', () => {
  it('a next date moved back skips what was paid, and still moves forward', () => {
    const paid = new Set(['2026-11-05', '2026-12-05']);
    expect(duePayments(cost({ nextDate: '2026-10-05' }), '2026-12-20', paid)).toEqual({
      dates: ['2026-10-05'],
      nextDate: '2027-01-05',
    });
  });
});

describe('dueTotal', () => {
  it('R18: three late rents of 700 € add up to 2,100 €', () => {
    expect(dueTotal(70000, ['2026-10-05', '2026-11-05', '2026-12-05'])).toBe(210000);
  });

  it('R17: nothing due costs nothing', () => {
    expect(dueTotal(70000, [])).toBe(0);
  });
});

describe('settlePayments', () => {
  const salaryReserves = [reserve('2026-12-01', 70000), reserve('2026-12-01', 20000, PHONE)];

  it('R4: salary arrives: the 900 € set aside pay rent and phone in full', () => {
    const result = settlePayments(salaryReserves, [
      payment(1, '2026-12-05', 70000),
      payment(2, '2026-12-12', 20000, { fixedExpenseId: PHONE }),
    ]);
    expect(byPayment(result)).toEqual([allocation(1, 70000, 0), allocation(2, 20000, 0)]);
  });

  it('R5: rent paid on day 5: pocket 900 € → 200 €, the free balance does not change', () => {
    expect(ledger(200000, salaryReserves, [payment(1, '2026-12-05', 70000)])).toEqual({
      total: 130000,
      free: 110000,
      pocket: 20000,
    });
  });

  it('R9: salary arrives: 2,000 = 1,100 (free) + 900 (fixed)', () => {
    expect(ledger(200000, salaryReserves, [])).toEqual({
      total: 200000,
      free: 110000,
      pocket: 90000,
    });
  });

  it('R17: gym every 4 weeks falls twice: the second 30 € come from the free balance', () => {
    const result = settlePayments(
      [reserve('2027-01-01', 3000, GYM)],
      [
        payment(1, '2027-01-02', 3000, { fixedExpenseId: GYM }),
        payment(2, '2027-01-30', 3000, { fixedExpenseId: GYM }),
      ],
    );
    expect(byPayment(result)).toEqual([allocation(1, 3000, 0), allocation(2, 0, 3000)]);
  });

  it('R17: gym every 4 weeks during a year: only one payment comes from the free balance', () => {
    const gym = cost({ nextDate: '2027-01-02', frequency: 'every_4_weeks', paymentDay: 2 });
    const { dates } = duePayments(gym, '2027-12-31');
    const reserves = Array.from({ length: 12 }, (_, m) =>
      reserve(`2027-${pad(m + 1)}-01`, 3000, GYM),
    );
    const result = settlePayments(
      reserves,
      dates.map((date, i) => payment(i + 1, date, 3000, { fixedExpenseId: GYM })),
    );

    expect(dates).toHaveLength(13);
    expect(result.filter((a) => a.fromFreeCents > 0)).toEqual([allocation(2, 0, 3000)]);
  });

  it('R17: electricity 60 € set aside, real bill 72 €: 60 from the pocket + 12 from free', () => {
    const bill = payment(1, '2026-12-10', 6000, { amountCents: 7200 });
    expect(settlePayments([reserve('2026-12-01', 6000)], [bill])).toEqual([
      allocation(1, 6000, 1200),
    ]);
  });

  it('R17: electricity 60 € set aside, real bill 50 €: 50 from the pocket, 10 back to free', () => {
    const bill = payment(1, '2026-12-10', 6000, { amountCents: 5000 });
    expect(settlePayments([reserve('2026-12-01', 6000)], [bill])).toEqual([
      allocation(1, 5000, 0, 1000),
    ]);
  });

  it('R17: a bigger bill never takes the money of the other fixed costs', () => {
    const result = settlePayments(salaryReserves, [
      payment(1, '2026-12-05', 70000, { amountCents: 75000 }),
      payment(2, '2026-12-12', 20000, { fixedExpenseId: PHONE }),
    ]);
    expect(byPayment(result)).toEqual([allocation(1, 70000, 5000), allocation(2, 20000, 0)]);
  });

  it('R17: gym 30 € added when 900 € are set aside → 930 € cover the three payments', () => {
    const payments = [
      payment(1, '2026-12-05', 70000),
      payment(2, '2026-12-12', 20000, { fixedExpenseId: PHONE }),
      payment(3, '2026-12-20', 3000, { fixedExpenseId: GYM }),
    ];
    const result = settlePayments([...salaryReserves, reserve('2026-12-03', 3000, GYM)], payments);
    expect(byPayment(result)).toEqual([
      allocation(1, 70000, 0),
      allocation(2, 20000, 0),
      allocation(3, 3000, 0),
    ]);
  });

  it('R17: on the day of the salary, the money is set aside first', () => {
    expect(
      settlePayments([reserve('2026-12-05', 70000)], [payment(1, '2026-12-05', 70000)]),
    ).toEqual([allocation(1, 70000, 0)]);
  });

  it('R17: a payment before the salary comes from the free balance', () => {
    expect(
      settlePayments([reserve('2026-12-06', 70000)], [payment(1, '2026-12-05', 70000)]),
    ).toEqual([allocation(1, 0, 70000)]);
  });

  it('R17: a short pocket gives what it holds and the rest comes from free', () => {
    expect(
      settlePayments([reserve('2026-12-01', 50000)], [payment(1, '2026-12-05', 70000)]),
    ).toEqual([allocation(1, 50000, 20000)]);
  });

  it('R17: rent not paid yet and a second gym payment: 30 € from free, 700 € still set aside', () => {
    const reserves = [reserve('2026-12-01', 70000), reserve('2026-12-01', 3000, GYM)];
    const gym = [
      payment(1, '2026-12-02', 3000, { fixedExpenseId: GYM }),
      payment(2, '2026-12-30', 3000, { fixedExpenseId: GYM }),
    ];
    expect(byPayment(settlePayments(reserves, gym))).toEqual([
      allocation(1, 3000, 0),
      allocation(2, 0, 3000),
    ]);
    const before = ledger(200000, reserves, gym.slice(0, 1));
    // Can spend −30 €.
    expect(ledger(200000, reserves, gym)).toEqual({
      total: before.total - 3000,
      free: before.free - 3000,
      pocket: 70000,
    });
    // Deleting it gives nothing back: the rent's money stays.
    expect(ledger(200000, reserves, [gym[0], { ...gym[1], amountCents: 0 }])).toEqual(before);
  });

  it('R17: the real date decides which payment uses the money', () => {
    const early = payment(1, '2026-12-05', 70000);
    const late = payment(2, '2026-12-12', 70000);
    const reserves = [reserve('2026-12-01', 70000)];
    expect(byPayment(settlePayments(reserves, [late, early]))).toEqual([
      allocation(1, 70000, 0),
      allocation(2, 0, 70000),
    ]);
    expect(byPayment(settlePayments(reserves, [late, { ...early, date: '2026-12-13' }]))).toEqual([
      allocation(1, 0, 70000),
      allocation(2, 70000, 0),
    ]);
  });

  it('R17: each payment uses the oldest money set aside, whole, and the rest is unused', () => {
    const [first, second] = [reserve('2026-11-28', 70000), reserve('2026-12-23', 75000)];
    const other = reserve('2026-11-28', 20000, PHONE);
    const rent = payment(1, '2026-12-27', 70000);
    expect(settle([second, first], [rent])).toEqual([
      { ...allocation(1, 70000, 0), reserveId: first.id },
    ]);
    expect(unusedReserves([second, first, other], [rent])).toEqual([second, other]);
    expect(unusedReserves([second, first], [])).toEqual([second, first]);
    expect(settle([], [rent])[0].reserveId).toBeNull();
    // A deleted payment used it too: its money was given back.
    expect(unusedReserves([first], [{ ...rent, amountCents: 0 }])).toEqual([]);
  });

  it('R17: same day: the payment due first takes the money first', () => {
    const result = settlePayments(
      [reserve('2026-12-01', 70000)],
      [payment(1, '2026-12-12', 70000), payment(2, '2026-12-05', 70000, { date: '2026-12-12' })],
    );
    expect(byPayment(result)).toEqual([allocation(1, 0, 70000), allocation(2, 70000, 0)]);
  });

  it('R17: same day and same due date: the lowest id takes the money first', () => {
    const result = settlePayments(
      [reserve('2026-12-01', 70000)],
      [payment(8, '2026-12-05', 70000), payment(3, '2026-12-05', 70000)],
    );
    expect(byPayment(result)).toEqual([allocation(3, 70000, 0), allocation(8, 0, 70000)]);
  });

  it('R17: a deleted payment sends its money to the free balance, not to the next one', () => {
    const result = settlePayments(
      [reserve('2026-12-01', 70000)],
      [
        payment(1, '2026-12-05', 70000, { amountCents: 0 }),
        payment(2, '2026-12-12', 20000, { fixedExpenseId: PHONE }),
      ],
    );
    expect(byPayment(result)).toEqual([allocation(1, 0, 0, 70000), allocation(2, 0, 20000)]);
  });

  it('R17: a deleted payment with an empty pocket releases nothing', () => {
    expect(settlePayments([], [payment(1, '2026-12-05', 70000, { amountCents: 0 })])).toEqual([
      allocation(1, 0, 0, 0),
    ]);
  });

  it('R17: no payments, no allocations', () => {
    expect(settlePayments([], [])).toEqual([]);
    expect(settlePayments(salaryReserves, [])).toEqual([]);
  });

  it('D2: rent due 5 Dec without a salary comes from the free balance', () => {
    expect(settlePayments([], [payment(1, '2026-12-05', 70000)])).toEqual([
      allocation(1, 0, 70000),
    ]);
  });

  it('D2: the salary of 5 Dec recorded on 15 Dec: rent comes out of the 900 €, 200 € left', () => {
    const rent = payment(1, '2026-12-05', 70000);
    const late = [reserve('2026-12-05', 70000), reserve('2026-12-05', 20000, PHONE)];

    expect(settlePayments(late, [rent])).toEqual([allocation(1, 70000, 0)]);
    expect(ledger(200000, late, [rent])).toEqual({ total: 130000, free: 110000, pocket: 20000 });
  });

  it('D2: that salary is deleted: nothing is set aside and rent comes from free', () => {
    // The rent stays, because it did happen.
    expect(ledger(0, [], [payment(1, '2026-12-05', 70000)])).toEqual({
      total: -70000,
      free: -70000,
      pocket: 0,
    });
  });

  it('R18: past payments generated before the salary is recorded end up paid by it', () => {
    const payments = [
      payment(1, '2026-12-05', 70000),
      payment(2, '2026-12-12', 20000, { fixedExpenseId: PHONE }),
    ];
    expect(
      ledger(200000, [reserve('2026-12-05', 70000), reserve('2026-12-05', 20000, PHONE)], payments),
    ).toEqual({
      total: 110000,
      free: 110000,
      pocket: 0,
    });
  });

  it('Edge cases: the salary is late: the next payments come from the free balance', () => {
    const result = settlePayments(salaryReserves, [
      payment(1, '2026-12-05', 70000),
      payment(2, '2026-12-12', 20000, { fixedExpenseId: PHONE }),
      payment(3, '2027-01-05', 70000),
    ]);
    expect(byPayment(result)).toEqual([
      allocation(1, 70000, 0),
      allocation(2, 20000, 0),
      allocation(3, 0, 70000),
    ]);
  });

  it('Edge cases: a payment is never blocked, the free balance goes negative', () => {
    expect(ledger(50000, [], [payment(1, '2026-12-05', 70000)])).toEqual({
      total: -20000,
      free: -20000,
      pocket: 0,
    });
  });
});

describe('paymentMovements', () => {
  const bill = payment(7, '2026-12-05', 6000, {
    date: '2026-12-08',
    amountCents: 7200,
    fixedExpenseId: GYM,
    category: 'health',
    note: 'Real bill',
  });
  const link = { date: '2026-12-08', fixedExpenseId: GYM, fixedPaymentId: 7, budgetId: null };
  const spent = {
    ...link,
    kind: 'expense',
    toPocketId: null,
    category: 'health',
    note: 'Real bill',
  };
  const released = {
    ...link,
    kind: 'transfer',
    fromPocketId: FIXED_POCKET,
    toPocketId: null,
    category: null,
    note: null,
  };

  it('R5: paid from the pocket: one expense from the fixed costs pocket', () => {
    const rent = payment(1, '2026-12-05', 70000);
    expect(
      paymentMovements(rent, { ...allocation(1, 70000, 0), reserveId: null }, FIXED_POCKET),
    ).toEqual([
      {
        date: '2026-12-05',
        kind: 'expense',
        amountCents: 70000,
        fromPocketId: FIXED_POCKET,
        toPocketId: null,
        category: 'housing',
        note: null,
        fixedExpenseId: RENT,
        fixedPaymentId: 1,
        budgetId: null,
      },
    ]);
  });

  it('D3: a short pocket gives two expenses, dated on the real date: pocket then free', () => {
    expect(
      paymentMovements(bill, { ...allocation(7, 6000, 1200), reserveId: null }, FIXED_POCKET),
    ).toEqual([
      { ...spent, amountCents: 6000, fromPocketId: FIXED_POCKET },
      { ...spent, amountCents: 1200, fromPocketId: null },
    ]);
  });

  it('R17: a smaller bill: the expense, then a transfer of what is left to free', () => {
    expect(
      paymentMovements(bill, { ...allocation(7, 5000, 0, 1000), reserveId: null }, FIXED_POCKET),
    ).toEqual([
      { ...spent, amountCents: 5000, fromPocketId: FIXED_POCKET },
      { ...released, amountCents: 1000 },
    ]);
  });

  it('D3: all three parts keep their order', () => {
    expect(
      paymentMovements(bill, { ...allocation(7, 5000, 2200, 1000), reserveId: null }, FIXED_POCKET),
    ).toEqual([
      { ...spent, amountCents: 5000, fromPocketId: FIXED_POCKET },
      { ...spent, amountCents: 2200, fromPocketId: null },
      { ...released, amountCents: 1000 },
    ]);
  });

  it('R17: paid only from the free balance: one expense', () => {
    expect(
      paymentMovements(bill, { ...allocation(7, 0, 7200), reserveId: null }, FIXED_POCKET),
    ).toEqual([{ ...spent, amountCents: 7200, fromPocketId: null }]);
  });

  it('R17: a deleted payment only gives its money back', () => {
    expect(
      paymentMovements(bill, { ...allocation(7, 0, 0, 6000), reserveId: null }, FIXED_POCKET),
    ).toEqual([{ ...released, amountCents: 6000 }]);
  });

  it('R17: a deleted payment with nothing set aside has no movements', () => {
    expect(
      paymentMovements(bill, { ...allocation(7, 0, 0), reserveId: null }, FIXED_POCKET),
    ).toEqual([]);
  });
});

/** mulberry32: a small seeded generator, so a failing scenario can be reproduced. */
function rng(seed: number) {
  let state = seed >>> 0;
  return (below: number): number => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * below);
  };
}

function shuffle<T>(random: (below: number) => number, items: readonly T[]): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = random(i + 1);
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

function scenario(seed: number) {
  const random = rng(seed);
  // Few days, so that several things often fall on the same one.
  const day = () => `2026-12-${pad(1 + random(random(2) === 0 ? 4 : 28))}`;
  const money = () => (1 + random(20)) * 500 + (random(4) === 0 ? random(100) : 0);

  const fixedCost = () => [RENT, PHONE, GYM][random(3)];
  const reserves = Array.from({ length: random(8) }, () => reserve(day(), money(), fixedCost()));
  const payments = Array.from({ length: random(10) }, (_, i) => {
    const plannedCents = money();
    const kind = random(4);
    const amountCents = [
      0, // deleted
      plannedCents,
      plannedCents + money(),
      1 + random(plannedCents),
    ][kind];
    const dueDate = day();
    return payment(i + 1, dueDate, plannedCents, {
      amountCents,
      fixedExpenseId: fixedCost(),
      date: random(4) === 0 ? day() : dueDate,
    });
  });
  return { random, reserves, payments, incomeCents: random(300000) };
}

const SCENARIOS = 500;

function forEachScenario(check: (s: ReturnType<typeof scenario>) => void) {
  for (let seed = 1; seed <= SCENARIOS; seed++) {
    try {
      check(scenario(seed));
    } catch (error) {
      throw new Error(`seed ${seed}: ${(error as Error).message}`);
    }
  }
}

describe('settlePayments on random scenarios', () => {
  it('R17: every payment is split into parts that add up to it, none negative', () => {
    forEachScenario(({ reserves, payments }) => {
      const result = byPayment(settlePayments(reserves, payments));

      expect(result.map((a) => a.paymentId)).toEqual(payments.map((p) => p.id));
      result.forEach((a, i) => {
        expect(a.fromPocketCents + a.fromFreeCents).toBe(payments[i].amountCents);
        expect(a.fromPocketCents).toBeGreaterThanOrEqual(0);
        expect(a.fromFreeCents).toBeGreaterThanOrEqual(0);
        expect(a.releasedCents).toBeGreaterThanOrEqual(0);
      });
    });
  });

  it('D2: replayed in order, each payment uses the oldest free money of its own fixed cost', () => {
    forEachScenario(({ reserves, payments }) => {
      const key = (p: FixedPayment) => `${p.date} ${p.dueDate} ${pad(p.id)}`;
      const free = [...reserves].sort((a, b) =>
        a.date === b.date ? a.id - b.id : a.date < b.date ? -1 : 1,
      );
      const result = settle(reserves, payments);
      for (const p of [...payments].sort((a, b) => (key(a) < key(b) ? -1 : 1))) {
        const index = free.findIndex(
          (own) => own.fixedExpenseId === p.fixedExpenseId && own.date <= p.date,
        );
        const [used] = index < 0 ? [] : free.splice(index, 1);
        const setAside = used?.amountCents ?? 0;
        const fromPocket = Math.min(p.amountCents, setAside);
        expect(result.find((a) => a.paymentId === p.id)).toEqual({
          ...allocation(p.id, fromPocket, p.amountCents - fromPocket, setAside - fromPocket),
          reserveId: used?.id ?? null,
        });
      }
      const ids = (list: readonly Reserve[]) => list.map((item) => item.id).sort((a, b) => a - b);
      expect(ids(unusedReserves(reserves, payments))).toEqual(ids(free));
    });
  });

  it('D2: the order of the lists does not change any allocation, and they are not mutated', () => {
    forEachScenario(({ random, reserves, payments }) => {
      const copy = structuredClone({ reserves, payments });
      const expected = byPayment(settlePayments(reserves, payments));
      expect({ reserves, payments }).toEqual(copy);

      for (let round = 0; round < 3; round++) {
        const again = settlePayments(shuffle(random, reserves), shuffle(random, payments));
        expect(byPayment(again)).toEqual(expected);
      }
    });
  });

  it('R9: total balance = free balance + fixed costs pocket', () => {
    forEachScenario(({ reserves, payments, incomeCents }) => {
      const { total, free, pocket } = ledger(incomeCents, reserves, payments);
      const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);
      const used = settlePayments(reserves, payments).map(
        (a) => a.fromPocketCents + a.releasedCents,
      );

      expect(total).toBe(free + pocket);
      expect(total).toBe(incomeCents - sum(payments.map((p) => p.amountCents)));
      expect(pocket).toBe(sum(reserves.map((r) => r.amountCents)) - sum(used));
      expect(pocket).toBeGreaterThanOrEqual(0);
    });
  });
});

describe('paymentDayFor (R17)', () => {
  const before = { nextDate: '2027-02-28', frequency: 'monthly', paymentDay: 31 } as const;

  it('a new fixed cost takes the day of its date', () => {
    expect(paymentDayFor({ nextDate: '2027-01-05', frequency: 'monthly' }, null)).toBe(5);
  });

  it('keeps the 31st while the date and the frequency stay', () => {
    expect(paymentDayFor({ nextDate: '2027-02-28', frequency: 'monthly' }, before)).toBe(31);
  });

  it('takes the new day when the date or the frequency changes', () => {
    expect(paymentDayFor({ nextDate: '2027-03-15', frequency: 'monthly' }, before)).toBe(15);
    expect(
      paymentDayFor(
        { nextDate: '2027-02-02', frequency: 'monthly' },
        { nextDate: '2027-02-02', frequency: 'every_4_weeks', paymentDay: 5 },
      ),
    ).toBe(2);
  });
});

describe('paymentExpense', () => {
  it('is one expense with the full amount', () => {
    expect(
      paymentExpense({
        id: 7,
        fixedExpenseId: 3,
        dueDate: '2027-01-05',
        date: '2027-01-06',
        plannedCents: 6000,
        amountCents: 7200,
        category: 'housing',
        note: 'Winter',
      }),
    ).toMatchObject({
      date: '2027-01-06',
      kind: 'expense',
      amountCents: 7200,
      category: 'housing',
      note: 'Winter',
    });
  });
});
