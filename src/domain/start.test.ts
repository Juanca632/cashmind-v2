/**
 * @jest-environment node
 */
import { freeBalance, pocketBalance, totalBalance } from './balances';
import { savedThisCycle } from './cycles';
import {
  firstDate,
  openingDraft,
  openingEffect,
  openingTotal,
  validateOpenings,
  validateStartDate,
  type OpeningPocket,
  type Openings,
} from './start';
import type {
  FixedPayment,
  Movement,
  MovementDraft,
  MovementKind,
  Pocket,
  PocketType,
} from './types';

// Example of specs/006-first-run: today 15 Dec, salary on 5 Dec, start date 4 Dec,
// 500 € in the account and 600 € in Livret A. All amounts are integer cents.
const START = '2026-12-04';
const TODAY = '2026-12-15';
const FIXED = 1; // "Fixed costs" pocket
const LIVRET = 2; // "Livret A"
const TRAVEL = 3; // "Travel"

let nextId = 1;
/** Builds a movement; each test only states what matters. */
function mv(
  kind: MovementKind,
  amountCents: number,
  opts: { from?: number | null; to?: number | null; date?: string } = {},
): Movement {
  return {
    id: nextId++,
    date: opts.date ?? '2026-12-10',
    kind,
    amountCents,
    fromPocketId: opts.from ?? null,
    toPocketId: opts.to ?? null,
    category: kind === 'expense' || kind === 'refund' ? 'other' : null,
    note: null,
    fixedExpenseId: null,
    fixedPaymentId: null,
    budgetId: null,
    cycleId: null,
  };
}

/** A draft as data/ would save it. */
function save(draft: MovementDraft): Movement {
  return { ...draft, id: nextId++, cycleId: null };
}

/** The saved opening movements of some places; 0 € has none. */
function opened(
  places: readonly (readonly [number | null, number])[],
  startDate: string = START,
): Movement[] {
  return places.flatMap(([pocketId, cents]) => {
    const draft = openingDraft(pocketId, cents, startDate);
    return draft === null ? [] : [save(draft)];
  });
}

function pocket(
  id: number,
  name: string,
  opts: { type?: PocketType; closed?: boolean } = {},
): Pocket {
  return {
    id,
    name,
    type: opts.type ?? 'savings',
    closedAt: opts.closed ? '2026-12-01T10:00:00.000Z' : null,
    dueDate: null,
    createdAt: '2026-11-01T10:00:00.000Z',
  };
}

function entry(pocketId: number | null, name: string, amountCents: number | null): OpeningPocket {
  return { pocketId, name, amountCents };
}

function openings(accountCents: number | null, ...pockets: OpeningPocket[]): Openings {
  return { accountCents, pockets };
}

function payment(date: string, amountCents: number, dueDate: string = date): FixedPayment {
  return {
    id: nextId++,
    fixedExpenseId: 1,
    dueDate,
    date,
    plannedCents: 90000,
    amountCents,
    category: 'housing',
    note: null,
  };
}

const cycleFrom = (start: string) => ({ start, nextStart: null });

// ---------------------------------------------------------------------------

describe('validateStartDate', () => {
  it('R18: I start on 15 Dec, the salary arrived on the 5th: start date 4 Dec is accepted', () => {
    expect(validateStartDate('2026-12-04', TODAY, null)).toBeNull();
  });

  it('R18: no date chosen is "required"', () => {
    expect(validateStartDate(null, TODAY, null)).toBe('required');
    expect(validateStartDate(null, TODAY, '2026-12-05')).toBe('required');
  });

  it('R28: today is 12 Dec, a start date of 14 Dec is in the future', () => {
    expect(validateStartDate('2026-12-14', '2026-12-12', null)).toBe('future');
  });

  it('R28: the start date can be today, but not tomorrow', () => {
    expect(validateStartDate('2026-12-15', TODAY, null)).toBeNull();
    expect(validateStartDate('2026-12-16', TODAY, null)).toBe('future');
  });

  it('R28: a date of next year is in the future, although its day and month are earlier', () => {
    expect(validateStartDate('2027-01-01', TODAY, null)).toBe('future');
  });

  it('R18: it can be the day of the first thing recorded, or an earlier one', () => {
    expect(validateStartDate('2026-12-05', TODAY, '2026-12-05')).toBeNull();
    expect(validateStartDate('2026-12-04', TODAY, '2026-12-05')).toBeNull();
    expect(validateStartDate('2026-11-01', TODAY, '2026-12-05')).toBeNull();
  });

  it('R18: it cannot be later than the first thing recorded', () => {
    expect(validateStartDate('2026-12-06', TODAY, '2026-12-05')).toBe('after_first');
    expect(validateStartDate(TODAY, TODAY, '2026-12-05')).toBe('after_first');
  });

  // AMBIGUOUS: a date that is both in the future and after the first thing recorded. The contract
  // does not give a precedence; "future" is read as the first check, as listed in the return type.
  it('R28: a date in the future is "future" even when it is also after the first thing', () => {
    expect(validateStartDate('2026-12-20', TODAY, '2026-12-05')).toBe('future');
  });
});

// ---------------------------------------------------------------------------

describe('validateOpenings', () => {
  const existing = [pocket(FIXED, 'Fixed costs', { type: 'fixed' }), pocket(LIVRET, 'Livret A')];

  it('R18: 500 € in the account and a new Livret A with 600 € can be saved', () => {
    expect(validateOpenings(openings(50000, entry(null, 'Livret A', 60000)), [])).toBeNull();
  });

  it('R18: 0 € in the account and a pocket with 0 € are accepted', () => {
    expect(validateOpenings(openings(0, entry(null, 'Travel', 0)), existing)).toBeNull();
  });

  it('R18: an account with no pockets at all can be saved', () => {
    expect(validateOpenings(openings(0), [])).toBeNull();
  });

  it.each([
    ['not a valid amount', null],
    ['below 0', -1],
    ['not a whole number of cents', 10.5],
    ['not a number', Number.NaN],
  ])('R18: an account amount that is %s is "invalid"', (_label, amount) => {
    expect(validateOpenings(openings(amount), [])).toEqual({ account: 'invalid', pockets: [] });
  });

  it.each([
    ['not a valid amount', null],
    ['below 0', -100],
    ['not a whole number of cents', 0.5],
  ])('R18: a pocket amount that is %s is "invalid"', (_label, amount) => {
    const result = validateOpenings(
      openings(0, entry(LIVRET, 'Livret A', 60000), entry(null, 'Travel', amount)),
      existing,
    );

    expect(result?.account).toBeUndefined();
    expect(result?.pockets).toEqual([{}, { amount: 'invalid' }]);
  });

  it('R10: a new pocket needs a name; only spaces is no name', () => {
    const result = validateOpenings(
      openings(0, entry(null, '', 100), entry(null, '   ', 100)),
      existing,
    );

    expect(result?.pockets).toEqual([{ name: 'required' }, { name: 'required' }]);
  });

  it('R10: a new pocket cannot take the name of an open savings pocket', () => {
    const result = validateOpenings(openings(0, entry(null, 'Livret A', 100)), existing);

    expect(result?.pockets).toEqual([{ name: 'taken' }]);
  });

  it('R10: capital letters and spaces around the name do not matter', () => {
    const result = validateOpenings(openings(0, entry(null, '  lIVRET a  ', 100)), existing);

    expect(result?.pockets).toEqual([{ name: 'taken' }]);
  });

  it('R10: the second of two new pockets with the same name is "taken", not the first', () => {
    const result = validateOpenings(
      openings(0, entry(null, 'Travel', 100), entry(null, ' TRAVEL ', 200)),
      [],
    );

    expect(result?.pockets).toEqual([{}, { name: 'taken' }]);
  });

  it('R10: the name of a closed savings pocket is free', () => {
    const closed = [pocket(TRAVEL, 'Travel', { closed: true })];

    expect(validateOpenings(openings(0, entry(null, 'Travel', 100)), closed)).toBeNull();
  });

  it('R10: only savings pockets take a name', () => {
    const budget = [pocket(TRAVEL, 'Travel', { type: 'budget' })];

    expect(validateOpenings(openings(0, entry(null, 'Travel', 100)), budget)).toBeNull();
  });

  it('R10: the name of an existing pocket is not checked', () => {
    const all = [pocket(LIVRET, 'Livret A'), pocket(TRAVEL, 'Travel')];

    expect(
      validateOpenings(
        openings(0, entry(LIVRET, 'Livret A', 100), entry(TRAVEL, 'Travel', 200)),
        all,
      ),
    ).toBeNull();
  });

  it('R10, R18: all the wrong fields are reported together, one entry per pocket', () => {
    const result = validateOpenings(
      openings(
        null,
        entry(null, '', null),
        entry(LIVRET, 'Livret A', 100),
        entry(null, 'livret a', -1),
      ),
      existing,
    );

    expect(result).toEqual({
      account: 'invalid',
      pockets: [{ name: 'required', amount: 'invalid' }, {}, { name: 'taken', amount: 'invalid' }],
    });
  });
});

// ---------------------------------------------------------------------------

describe('openingTotal', () => {
  it('R18: 500 € in the account and 600 € in Livret A: total 1,100 €', () => {
    expect(openingTotal(openings(50000, entry(null, 'Livret A', 60000)))).toBe(110000);
  });

  it('R1: the account plus every pocket', () => {
    expect(
      openingTotal(openings(50000, entry(LIVRET, 'Livret A', 60000), entry(null, 'Travel', 30000))),
    ).toBe(140000);
  });

  it('R1: nothing entered but zeros is 0 €', () => {
    expect(openingTotal(openings(0))).toBe(0);
    expect(openingTotal(openings(0, entry(null, 'Travel', 0)))).toBe(0);
  });

  it('R18: an amount that is not valid yet counts as 0', () => {
    expect(openingTotal(openings(null, entry(null, 'Livret A', 60000)))).toBe(60000);
    expect(openingTotal(openings(50000, entry(null, 'Livret A', null)))).toBe(50000);
    expect(openingTotal(openings(null, entry(null, 'Livret A', null)))).toBe(0);
    expect(
      openingTotal(openings(50000, entry(null, 'Travel', -100), entry(null, 'Car', 10.5))),
    ).toBe(50000);
  });
});

// ---------------------------------------------------------------------------

describe('openingDraft', () => {
  it('R18, D3: the account: 500 € come into the free balance on the start date', () => {
    expect(openingDraft(null, 50000, START)).toEqual({
      date: START,
      kind: 'opening',
      amountCents: 50000,
      fromPocketId: null,
      toPocketId: null,
      category: null,
      note: null,
      fixedExpenseId: null,
      fixedPaymentId: null,
      budgetId: null,
    });
  });

  it('R10, D3: a pocket: 600 € come into Livret A on the start date', () => {
    expect(openingDraft(LIVRET, 60000, START)).toEqual({
      date: START,
      kind: 'opening',
      amountCents: 60000,
      fromPocketId: null,
      toPocketId: LIVRET,
      category: null,
      note: null,
      fixedExpenseId: null,
      fixedPaymentId: null,
      budgetId: null,
    });
  });

  it('D3: 0 € needs no movement, in the account or in a pocket', () => {
    expect(openingDraft(null, 0, START)).toBeNull();
    expect(openingDraft(LIVRET, 0, START)).toBeNull();
  });

  it('R1: balance 0 €, salary 2,000 €, expense 30 €: balance 1,970 €', () => {
    const movements = opened([[null, 0]]);
    expect(totalBalance(movements, START)).toBe(0);

    movements.push(mv('salary', 200000));
    expect(totalBalance(movements, START)).toBe(200000);

    movements.push(mv('expense', 3000));
    expect(totalBalance(movements, START)).toBe(197000);
  });

  it('R9: 2,000 € opened, 900 € set aside: 2,000 = 1,100 (free) + 900 (fixed)', () => {
    const movements = [...opened([[null, 200000]]), mv('transfer', 90000, { to: FIXED })];

    expect(totalBalance(movements, START)).toBe(200000);
    expect(freeBalance(movements, START)).toBe(110000);
    expect(pocketBalance(movements, FIXED, START)).toBe(90000);
  });

  it('D3: 2,000 € opened, 900 € set aside, rent 700 € from the pocket: 1,300 / 1,100 / 200', () => {
    const movements = [
      ...opened([[null, 200000]]),
      mv('transfer', 90000, { to: FIXED }),
      mv('expense', 70000, { from: FIXED }),
    ];

    expect(totalBalance(movements, START)).toBe(130000);
    expect(freeBalance(movements, START)).toBe(110000);
    expect(pocketBalance(movements, FIXED, START)).toBe(20000);
  });

  it('R18: 500 € and Livret A 600 €: balance 1,100 €, 500 € free, nothing saved', () => {
    const movements = opened([
      [null, 50000],
      [LIVRET, 60000],
    ]);

    expect(totalBalance(movements, START)).toBe(110000);
    expect(freeBalance(movements, START)).toBe(50000);
    expect(pocketBalance(movements, LIVRET, START)).toBe(60000);
    expect(savedThisCycle(movements, cycleFrom(START), new Set([LIVRET]))).toBe(0);
  });

  it('R18: then rent 900 € on 6 Dec (200 €) and the salary of the 5th (2,200 €)', () => {
    const movements = opened([
      [null, 50000],
      [LIVRET, 60000],
    ]);

    // Before the salary is recorded the rent comes out of the free balance.
    const rentFromFree = mv('expense', 90000, { date: '2026-12-06' });
    expect(totalBalance([...movements, rentFromFree], START)).toBe(20000);
    expect(freeBalance([...movements, rentFromFree], START)).toBe(-40000);

    // D2: the salary sets aside 900 € and the rent comes out of them.
    movements.push(
      mv('salary', 200000, { date: '2026-12-05' }),
      mv('transfer', 90000, { to: FIXED, date: '2026-12-05' }),
      mv('expense', 90000, { from: FIXED, date: '2026-12-06' }),
    );
    expect(totalBalance(movements, START)).toBe(220000);
    expect(freeBalance(movements, START)).toBe(160000);
    const saved = savedThisCycle(movements, cycleFrom('2026-12-05'), new Set([LIVRET]));
    expect(saved).toBe(0);
    // 400 € still to save (goal of the plan): can spend 1,200 €.
    expect(freeBalance(movements, START) - (40000 - saved)).toBe(120000);
  });

  it('R11: 1,100 € free from the opening, I move 250 €: free 850 €, saved 250 €', () => {
    const movements = [...opened([[null, 110000]]), mv('transfer', 25000, { to: LIVRET })];

    expect(freeBalance(movements, START)).toBe(85000);
    expect(savedThisCycle(movements, cycleFrom(START), new Set([LIVRET]))).toBe(25000);
  });

  it('R11: 600 € in Livret A from before, I save 400 € in Travel, then take the 600 € out', () => {
    const savings = new Set([LIVRET, TRAVEL]);
    const movements = [
      ...opened([
        [null, 110000],
        [LIVRET, 60000],
      ]),
      mv('transfer', 40000, { to: TRAVEL }),
    ];
    expect(savedThisCycle(movements, cycleFrom(START), savings)).toBe(40000);

    movements.push(mv('transfer', 60000, { from: LIVRET }));
    // Nothing is saved any more: pending is the whole goal of 400 € again.
    expect(savedThisCycle(movements, cycleFrom(START), savings)).toBe(0);
  });

  it('D1: an opening movement, dated on the start date itself, counts in the balances', () => {
    const movements = opened([[null, 50000]], START);

    expect(movements).toHaveLength(1);
    expect(totalBalance(movements, START)).toBe(50000);
  });

  it('D1: history before the start date does not touch the balances', () => {
    const movements = [
      ...opened([[null, 50000]]),
      mv('expense', 10000, { date: '2026-12-03' }),
      mv('salary', 200000, { date: '2026-11-05' }),
    ];

    expect(totalBalance(movements, START)).toBe(50000);
    expect(freeBalance(movements, START)).toBe(50000);
  });

  it('R18: what moved on the start date itself counts on top of the opening balances', () => {
    const movements = [...opened([[null, 50000]]), mv('expense', 3000, { date: START })];

    expect(totalBalance(movements, START)).toBe(47000);
  });

  it('R18: rent recorded before the salary leaves the free balance at −400 €', () => {
    const movements = [...opened([[null, 50000]]), mv('expense', 90000)];

    expect(freeBalance(movements, START)).toBe(-40000);
    expect(totalBalance(movements, START)).toBe(-40000);
  });
});

// ---------------------------------------------------------------------------

describe('openingEffect', () => {
  const saved = (): Movement[] => [
    mv('opening', 50000, { date: START }),
    mv('opening', 60000, { to: LIVRET, date: START }),
  ];
  const livret = (cents: number) => entry(LIVRET, 'Livret A', cents);

  it('R27: the account from 500 € to 520 €: balance +20 €, free +20 €', () => {
    expect(openingEffect(saved(), openings(52000, livret(60000)))).toEqual({
      effectCents: 2000,
      freeEffectCents: 2000,
    });
  });

  it('R18: after correcting to 520 €: balance 2,220 €, can spend 1,220 €', () => {
    const movements = [
      ...saved(),
      mv('salary', 200000, { date: '2026-12-05' }),
      mv('transfer', 90000, { to: FIXED, date: '2026-12-05' }),
      mv('expense', 90000, { from: FIXED, date: '2026-12-06' }),
    ];
    const effect = openingEffect(movements, openings(52000, livret(60000)));

    expect(totalBalance(movements, START) + effect.effectCents).toBe(222000);
    // Can spend = free balance − 400 € still to save.
    expect(freeBalance(movements, START) + effect.freeEffectCents - 40000).toBe(122000);
  });

  it('R27: a lower account amount gives a negative effect', () => {
    expect(openingEffect(saved(), openings(46500, livret(60000)))).toEqual({
      effectCents: -3500,
      freeEffectCents: -3500,
    });
  });

  it('R18: a forgotten pocket, Travel with 300 €: balance +300 €, free unchanged', () => {
    expect(
      openingEffect(saved(), openings(50000, livret(60000), entry(null, 'Travel', 30000))),
    ).toEqual({ effectCents: 30000, freeEffectCents: 0 });
  });

  it('R18: an existing pocket that had no opening movement gets one', () => {
    expect(
      openingEffect(saved(), openings(50000, livret(60000), entry(TRAVEL, 'Travel', 30000))),
    ).toEqual({ effectCents: 30000, freeEffectCents: 0 });
  });

  it('D3: Livret A from 600 € to 400 €: balance −200 €, free unchanged', () => {
    expect(openingEffect(saved(), openings(50000, livret(40000)))).toEqual({
      effectCents: -20000,
      freeEffectCents: 0,
    });
  });

  it('R18: a place set to 0 € loses its whole opening balance', () => {
    expect(openingEffect(saved(), openings(0, livret(0)))).toEqual({
      effectCents: -110000,
      freeEffectCents: -50000,
    });
  });

  // AMBIGUOUS: a pocket with an opening movement that is not in `after`. Read literally, `after`
  // is the whole set of opening balances, so that pocket's balance goes away.
  it('R27: a pocket that is not in `after` no longer has an opening balance', () => {
    expect(openingEffect(saved(), openings(50000))).toEqual({
      effectCents: -60000,
      freeEffectCents: 0,
    });
  });

  it('R27: the same balances have no effect', () => {
    expect(openingEffect(saved(), openings(50000, livret(60000)))).toEqual({
      effectCents: 0,
      freeEffectCents: 0,
    });
  });

  it('R18: with nothing saved, the whole openings are the effect', () => {
    expect(openingEffect([], openings(50000, entry(null, 'Livret A', 60000)))).toEqual({
      effectCents: 110000,
      freeEffectCents: 50000,
    });
  });

  it('R27: only opening movements matter, in any order, even before the start date', () => {
    const movements = [
      mv('expense', 10000, { date: '2026-11-20' }), // imported history (D1)
      mv('salary', 200000),
      mv('transfer', 25000, { to: LIVRET }),
      ...saved().reverse(),
      mv('refund', 500),
      mv('other_income', 5000),
      mv('expense', 45000, { from: LIVRET }),
    ];

    expect(openingEffect(movements, openings(52000, livret(60000)))).toEqual({
      effectCents: 2000,
      freeEffectCents: 2000,
    });
  });
});

// ---------------------------------------------------------------------------

describe('firstDate', () => {
  it('R18: nothing recorded: null', () => {
    expect(firstDate([], [])).toBeNull();
  });

  it('R18: the earliest movement, in any order', () => {
    const movements = [
      mv('expense', 10000, { date: '2026-12-10' }),
      mv('salary', 200000, { date: '2026-12-05' }),
      mv('expense', 3000, { date: '2026-12-12' }),
    ];

    expect(firstDate(movements, [])).toBe('2026-12-05');
  });

  it('R18: compares across months and years', () => {
    const movements = [
      mv('expense', 100, { date: '2027-01-02' }),
      mv('expense', 100, { date: '2026-12-30' }),
    ];

    expect(firstDate(movements, [payment('2027-01-01', 90000)])).toBe('2026-12-30');
  });

  it('R18: a payment counts by its date, not its due date', () => {
    expect(firstDate([], [payment('2026-12-08', 90000, '2026-12-06')])).toBe('2026-12-08');
  });

  it('R18: a payment earlier than every movement is the first', () => {
    const movements = [mv('expense', 100, { date: '2026-12-10' })];

    expect(firstDate(movements, [payment('2026-12-06', 90000)])).toBe('2026-12-06');
  });

  it('R18: a deleted payment (amount 0) does not count', () => {
    const movements = [mv('expense', 100, { date: '2026-12-10' })];

    expect(firstDate(movements, [payment('2026-12-06', 0)])).toBe('2026-12-10');
    expect(firstDate([], [payment('2026-12-06', 0)])).toBeNull();
  });

  it('R18: the first thing recorded limits the start date', () => {
    const first = firstDate([mv('salary', 200000, { date: '2026-12-05' })], []);

    expect(validateStartDate('2026-12-05', TODAY, first)).toBeNull();
    expect(validateStartDate('2026-12-06', TODAY, first)).toBe('after_first');
  });
});

// ---------------------------------------------------------------------------
// Properties on random valid data.

const SEEDS = 300;

/** Small seeded generator (mulberry32) so a failure can be reproduced. */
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

function forEachSeed(run: (rand: () => number) => void): void {
  for (let seed = 1; seed <= SEEDS; seed++) {
    try {
      run(mulberry32(seed));
    } catch (error) {
      throw new Error(`seed ${seed}: ${(error as Error).message}`);
    }
  }
}

const int = (rand: () => number, n: number) => Math.floor(rand() * n);
const pick = <T>(rand: () => number, xs: readonly T[]): T => xs[int(rand, xs.length)];
/** 0 € often enough to be tested. */
const amount = (rand: () => number) => (rand() < 0.2 ? 0 : 1 + int(rand, 500000));

const SAVINGS_IDS = [2, 3, 4, 5];

/**
 * Valid openings: some existing savings pockets and some new ones. `ids[i]` is the id that the
 * pocket `i` has once saved (a new one gets an id from `newId` on).
 */
function randomOpenings(rand: () => number, newId: number) {
  const pockets: OpeningPocket[] = [];
  const ids: number[] = [];
  for (const id of SAVINGS_IDS) {
    if (rand() < 0.5) {
      pockets.push(entry(id, `Pocket ${id}`, amount(rand)));
      ids.push(id);
    }
  }
  const created = int(rand, 3);
  for (let i = 0; i < created; i++) {
    pockets.push(entry(null, `New ${i}`, amount(rand)));
    ids.push(newId + i);
  }
  const value: Openings = { accountCents: amount(rand), pockets };
  return { value, ids };
}

/** The places and amounts of valid openings. */
function places(o: { value: Openings; ids: number[] }): [number | null, number][] {
  return [
    [null, o.value.accountCents as number],
    ...o.value.pockets.map((p, i): [number, number] => [o.ids[i], p.amountCents as number]),
  ];
}

/** Movements of every kind but `opening`, some on the start date and some imported history. */
function randomOthers(rand: () => number): Movement[] {
  const all: (number | null)[] = [null, FIXED, ...SAVINGS_IDS];
  const list: Movement[] = [];
  const count = int(rand, 30);
  for (let i = 0; i < count; i++) {
    const kind = pick<MovementKind>(rand, [
      'expense',
      'salary',
      'other_income',
      'refund',
      'transfer',
    ]);
    const date = pick(rand, ['2026-11-15', '2026-12-03', START, '2026-12-05', '2026-12-14']);
    let from: number | null = null;
    let to: number | null = null;
    if (kind === 'expense') from = pick(rand, all);
    else if (kind === 'transfer') {
      from = pick(rand, all);
      to = pick(
        rand,
        all.filter((p) => p !== from),
      );
    }
    list.push(mv(kind, 1 + int(rand, 300000), { from, to, date }));
  }
  return list;
}

function shuffle<T>(rand: () => number, xs: readonly T[]): T[] {
  const out = [...xs];
  for (let i = out.length - 1; i > 0; i--) {
    const j = int(rand, i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

describe('properties', () => {
  it('R18: random valid openings can be saved', () => {
    const existing = SAVINGS_IDS.map((id) => pocket(id, `Pocket ${id}`));
    forEachSeed((rand) => {
      expect(validateOpenings(randomOpenings(rand, 100).value, existing)).toBeNull();
    });
  });

  it('R18, R9: the drafts give total = openingTotal, free = account and each pocket', () => {
    forEachSeed((rand) => {
      const o = randomOpenings(rand, 100);
      const movements = shuffle(rand, opened(places(o)));
      const account = o.value.accountCents as number;

      expect(totalBalance(movements, START)).toBe(openingTotal(o.value));
      expect(freeBalance(movements, START)).toBe(account);
      let inPockets = 0;
      for (const [id, cents] of places(o)) {
        if (id === null) continue;
        expect(pocketBalance(movements, id, START)).toBe(cents);
        inPockets += cents;
      }
      expect(openingTotal(o.value)).toBe(account + inPockets);
      expect(savedThisCycle(movements, cycleFrom(START), new Set(o.ids))).toBe(0);
    });
  });

  it('R9: total = free + pockets with other movements mixed in with the drafts', () => {
    forEachSeed((rand) => {
      const o = randomOpenings(rand, 100);
      const movements = shuffle(rand, [...opened(places(o)), ...randomOthers(rand)]);
      const ids = new Set([FIXED, ...SAVINGS_IDS, ...o.ids]);
      const inPockets = [...ids].reduce((sum, id) => sum + pocketBalance(movements, id, START), 0);

      expect(totalBalance(movements, START)).toBe(freeBalance(movements, START) + inPockets);
    });
  });

  // AMBIGUOUS (see above): a pocket that is in `before` and not in `after` has no opening balance.
  it('R27: openingEffect is the difference of the balances before and after replacing', () => {
    forEachSeed((rand) => {
      // Built by hand, so this does not depend on openingDraft.
      const asMovements = (o: { value: Openings; ids: number[] }) =>
        places(o)
          .filter(([, cents]) => cents > 0)
          .map(([to, cents]) => mv('opening', cents, { to, date: START }));
      const old = randomOpenings(rand, 50);
      const next = randomOpenings(rand, 100);
      const others = randomOthers(rand);
      const before = shuffle(rand, [...others, ...asMovements(old)]);
      const after = [...others, ...asMovements(next)];

      expect(openingEffect(before, next.value)).toEqual({
        effectCents: totalBalance(after, START) - totalBalance(before, START),
        freeEffectCents: freeBalance(after, START) - freeBalance(before, START),
      });
    });
  });

  it('R18: firstDate is the earliest movement or payment that is not deleted', () => {
    forEachSeed((rand) => {
      const movements = randomOthers(rand).slice(0, int(rand, 5));
      const payments = Array.from({ length: int(rand, 5) }, () =>
        payment(
          pick(rand, ['2026-11-01', '2026-12-02', START, '2026-12-20']),
          rand() < 0.4 ? 0 : 90000,
          pick(rand, ['2026-10-01', '2026-12-31']),
        ),
      );
      const dates = [
        ...movements.map((m) => m.date),
        ...payments.filter((p) => p.amountCents > 0).map((p) => p.date),
      ].sort();

      expect(firstDate(movements, payments)).toBe(dates[0] ?? null);
    });
  });
});
