/**
 * @jest-environment node
 */
import { cycleSpending, spendingByCategory } from './categories';
import type { Category, Cycle, CycleRange, IsoDate, Movement } from './types';
import { CATEGORIES } from './types';

const RANGE: CycleRange = { start: '2026-12-04', nextStart: '2027-01-04' };
const FIXED_POCKET = 7;
const BUDGET_POCKET = 8;

let nextId = 1;
function mv(p: Partial<Movement> & Pick<Movement, 'kind' | 'amountCents' | 'date'>): Movement {
  return {
    id: nextId++,
    fromPocketId: null,
    toPocketId: null,
    category: null,
    note: null,
    fixedExpenseId: null,
    fixedPaymentId: null,
    budgetId: null,
    cycleId: null,
    ...p,
  };
}
function expense(
  date: IsoDate,
  amountCents: number,
  category: Category,
  extra: Partial<Movement> = {},
) {
  return mv({ kind: 'expense', date, amountCents, category, ...extra });
}
function refund(
  date: IsoDate,
  amountCents: number,
  category: Category,
  extra: Partial<Movement> = {},
) {
  return mv({ kind: 'refund', date, amountCents, category, ...extra });
}

function zeros(): Record<Category, number> {
  return Object.fromEntries(CATEGORIES.map((c) => [c, 0])) as Record<Category, number>;
}

describe('R14: refunds', () => {
  it('R14: dinner 60 € + refund 30 € (Eating out) = 30 € of Eating out', () => {
    const r = spendingByCategory(
      [expense('2026-12-10', 6000, 'eating_out'), refund('2026-12-11', 3000, 'eating_out')],
      RANGE,
    );
    expect(r.eating_out).toBe(3000);
  });

  it('R14: a refund only affects its own category', () => {
    const r = spendingByCategory(
      [
        expense('2026-12-10', 6000, 'eating_out'),
        expense('2026-12-10', 2000, 'leisure'),
        refund('2026-12-11', 3000, 'eating_out'),
      ],
      RANGE,
    );
    expect(r.leisure).toBe(2000);
  });

  it('R14: a refund into a pocket is also subtracted from the category', () => {
    const r = spendingByCategory(
      [
        expense('2026-12-10', 6000, 'leisure'),
        refund('2026-12-11', 1000, 'leisure', { toPocketId: BUDGET_POCKET }),
      ],
      RANGE,
    );
    expect(r.leisure).toBe(5000);
  });

  it('R14: a refund bigger than the spending leaves a negative total', () => {
    const r = spendingByCategory([refund('2026-12-11', 2500, 'health')], RANGE);
    expect(r.health).toBe(-2500);
  });
});

describe('R22: every expense counts', () => {
  it('R22: rent 700 € (fixed, Housing) + groceries 120 € = Housing 700, Groceries 120', () => {
    const r = spendingByCategory(
      [
        expense('2026-12-05', 70000, 'housing', { fromPocketId: FIXED_POCKET, fixedExpenseId: 1 }),
        expense('2026-12-06', 12000, 'groceries'),
      ],
      RANGE,
    );
    expect(r.housing).toBe(70000);
    expect(r.groceries).toBe(12000);
  });

  it('R22: budget pocket payments count', () => {
    const r = spendingByCategory(
      [expense('2026-12-06', 4000, 'leisure', { fromPocketId: BUDGET_POCKET })],
      RANGE,
    );
    expect(r.leisure).toBe(4000);
  });

  it('R22: expenses of the same category add up', () => {
    const r = spendingByCategory(
      [expense('2026-12-06', 1000, 'transport'), expense('2026-12-07', 250, 'transport')],
      RANGE,
    );
    expect(r.transport).toBe(1250);
  });

  it('R22: every category is present, 0 when nothing was spent', () => {
    const r = spendingByCategory([expense('2026-12-06', 1000, 'transport')], RANGE);
    expect(Object.keys(r).sort()).toEqual([...CATEGORIES].sort());
    expect(r).toEqual({ ...zeros(), transport: 1000 });
  });

  it('R22: an empty list gives all categories at 0', () => {
    expect(spendingByCategory([], RANGE)).toEqual(zeros());
  });

  it('R22: income, salary, opening and transfers have no category and are ignored', () => {
    const r = spendingByCategory(
      [
        mv({ kind: 'salary', date: '2026-12-04', amountCents: 200000 }),
        mv({ kind: 'other_income', date: '2026-12-05', amountCents: 5000 }),
        mv({ kind: 'opening', date: '2026-12-04', amountCents: 100000 }),
        mv({ kind: 'transfer', date: '2026-12-05', amountCents: 20000, toPocketId: 9 }),
      ],
      RANGE,
    );
    expect(r).toEqual(zeros());
  });
});

describe('R14, R22: range', () => {
  it('R14: the start day is included, the next salary day is excluded (R2)', () => {
    const r = spendingByCategory(
      [
        expense('2026-12-04', 100, 'other'),
        expense('2027-01-03', 200, 'other'),
        expense('2027-01-04', 400, 'other'),
        expense('2026-12-03', 800, 'other'),
      ],
      RANGE,
    );
    expect(r.other).toBe(300);
  });

  it('R14: an open cycle (nextStart null) has no upper limit', () => {
    const r = spendingByCategory([expense('2030-01-01', 500, 'other')], {
      start: '2026-12-04',
      nextStart: null,
    });
    expect(r.other).toBe(500);
  });

  it('R14: refunds outside the range are ignored too', () => {
    const r = spendingByCategory(
      [expense('2026-12-10', 5000, 'other'), refund('2027-01-10', 2000, 'other')],
      RANGE,
    );
    expect(r.other).toBe(5000);
  });
});

describe('R21, D1: history before the start date counts in statistics', () => {
  // Start date 4 Dec; the November history is imported as expenses dated before it.
  const NOVEMBER: CycleRange = { start: '2026-11-04', nextStart: '2026-12-04' };

  it('D1: imported November expenses dated before the start date show in the statistics', () => {
    const r = spendingByCategory(
      [
        expense('2026-11-05', 8500, 'groceries'),
        expense('2026-11-20', 1250, 'groceries'),
        refund('2026-11-21', 500, 'groceries'),
      ],
      NOVEMBER,
    );
    expect(r.groceries).toBe(9250);
  });

  it('D1: a movement on the start date itself (4 Dec) counts in the cycle that starts there', () => {
    const r = spendingByCategory([expense('2026-12-04', 700, 'health')], RANGE);
    expect(r.health).toBe(700);
  });

  it('D1: the day before the start date counts in the previous range, not in the new one', () => {
    const m = [expense('2026-12-03', 700, 'health')];
    expect(spendingByCategory(m, NOVEMBER).health).toBe(700);
    expect(spendingByCategory(m, RANGE).health).toBe(0);
  });
});

describe('F8: the spending of the current cycle', () => {
  const cycle = (id: number, startDate: IsoDate): Cycle => ({
    id,
    salaryMovementId: id,
    startDate,
    savingsPercent: 20,
    goalCents: 40000,
    fixedReservedCents: 90000,
    savingsDone: false,
  });
  const SAVINGS_POCKET = 9;
  /** The example of the spec. */
  const EXAMPLE = [
    expense('2026-12-05', 70000, 'housing', { fromPocketId: FIXED_POCKET, fixedPaymentId: 1 }),
    expense('2026-12-06', 12000, 'groceries'),
    expense('2026-12-07', 6000, 'eating_out'),
    refund('2026-12-08', 3000, 'eating_out'),
    expense('2026-12-09', 45000, 'transport', { fromPocketId: SAVINGS_POCKET }),
  ];
  const spending = (movements: Movement[], cycles = [cycle(1, '2026-12-04')]) =>
    cycleSpending({ cycles, movements, startDate: '2026-11-20' });
  const amounts = (movements: Movement[]) =>
    spending(movements).rows.map((r) => [r.category, r.amountCents]);

  it('R14, R22, R26: the example, the largest first, with its total', () => {
    expect(spending(EXAMPLE)).toEqual({
      since: '2026-12-04',
      totalCents: 130000,
      rows: [
        { category: 'housing', amountCents: 70000, share: 1 },
        { category: 'transport', amountCents: 45000, share: 45 / 70 },
        { category: 'groceries', amountCents: 12000, share: 12 / 70 },
        { category: 'eating_out', amountCents: 3000, share: 3 / 70 },
      ],
    });
  });

  it('400 € more of groceries goes above Transport', () => {
    expect(amounts([...EXAMPLE, expense('2026-12-10', 40000, 'groceries')]).slice(0, 3)).toEqual([
      ['housing', 70000],
      ['groceries', 52000],
      ['transport', 45000],
    ]);
  });

  it('R14: a category that was paid back in full is not listed', () => {
    const { rows, totalCents } = spending([...EXAMPLE, refund('2026-12-10', 3000, 'eating_out')]);
    expect(rows.map((r) => r.category)).toEqual(['housing', 'transport', 'groceries']);
    expect(totalCents).toBe(127000);
  });

  it('R14: shoes of November, refund 25 € in December: −25 €, last and without a bar', () => {
    const { rows, totalCents } = spending([
      ...EXAMPLE,
      expense('2026-11-28', 2500, 'other'),
      refund('2026-12-10', 2500, 'other'),
    ]);
    expect(rows.at(-1)).toEqual({ category: 'other', amountCents: -2500, share: null });
    expect(totalCents).toBe(127500);
  });

  it('with only refunds there are no bars', () => {
    const { rows } = spending([
      refund('2026-12-10', 2500, 'other'),
      refund('2026-12-10', 1000, 'health'),
    ]);
    expect(rows).toEqual([
      { category: 'health', amountCents: -1000, share: null },
      { category: 'other', amountCents: -2500, share: null },
    ]);
  });

  it('R22: on a tie, the order of the list of categories', () => {
    const tied = [
      expense('2026-12-10', 1000, 'other'),
      expense('2026-12-10', 1000, 'groceries'),
      expense('2026-12-10', 1000, 'health'),
    ];
    expect(amounts(tied).map(([category]) => category)).toEqual(['groceries', 'health', 'other']);
  });

  it('R2: only the current cycle counts, in any order', () => {
    const cycles = [cycle(2, '2026-12-08'), cycle(1, '2026-12-04')];
    const { since, rows } = spending(EXAMPLE, cycles);
    expect(since).toBe('2026-12-08');
    expect(rows.map((r) => [r.category, r.amountCents])).toEqual([
      ['transport', 45000],
      ['eating_out', -3000],
    ]);
  });

  it('R18: before the first salary it counts from the start date', () => {
    const { since, totalCents } = spending(
      [
        expense('2026-11-20', 1000, 'other'),
        expense('2026-12-01', 500, 'other'),
        // Imported history (R21).
        expense('2026-11-19', 9000, 'other'),
      ],
      [],
    );
    expect(since).toBe('2026-11-20');
    expect(totalCents).toBe(1500);
  });

  it('nothing spent: no rows and 0 €', () => {
    expect(spending([])).toEqual({ since: '2026-12-04', totalCents: 0, rows: [] });
  });

  it('SC-003: the rows add up to the total and are in order', () => {
    for (let seed = 1; seed <= 300; seed++) {
      const rnd = mulberry32(seed);
      const int = (n: number) => Math.floor(rnd() * n);
      const movements = Array.from({ length: int(20) }, () =>
        (rnd() < 0.6 ? expense : refund)(
          dayOf(int(60)),
          1 + int(50000),
          CATEGORIES[int(CATEGORIES.length)],
        ),
      );
      const { rows, totalCents } = spending(movements);
      const list = rows.map((r) => r.amountCents);
      expect({ seed, v: list.reduce((a, b) => a + b, 0) }).toEqual({ seed, v: totalCents });
      expect({ seed, list }).toEqual({ seed, list: [...list].sort((a, b) => b - a) });
      expect({ seed, zero: list.includes(0) }).toEqual({ seed, zero: false });
      for (const { amountCents, share } of rows) {
        const ok = amountCents < 0 ? share === null : share! > 0 && share! <= 1;
        expect({ seed, ok }).toEqual({ seed, ok: true });
      }
    }
  });
});

// ---- Property tests --------------------------------------------------------------------------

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

function dayOf(offset: number): IsoDate {
  return new Date(Date.UTC(2026, 10, 4 + offset)).toISOString().slice(0, 10);
}

describe('R14, R22: properties over random movements', () => {
  const RUNS = 250;

  it(`R22: per category = expenses − refunds inside the range, whatever the place (${RUNS} lists)`, () => {
    const range: CycleRange = { start: dayOf(10), nextStart: dayOf(40) };
    for (let seed = 1; seed <= RUNS; seed++) {
      const rnd = mulberry32(seed);
      const int = (n: number) => Math.floor(rnd() * n);
      const expected = zeros();
      const movements: Movement[] = [];
      const n = int(25);
      for (let i = 0; i < n; i++) {
        const offset = int(60);
        const date = dayOf(offset);
        const amount = 1 + int(100000);
        const category = CATEGORIES[int(CATEGORIES.length)];
        const place = [null, FIXED_POCKET, BUDGET_POCKET][int(3)];
        const inRange = offset >= 10 && offset < 40;
        const k = rnd();
        if (k < 0.6) {
          movements.push(expense(date, amount, category, { fromPocketId: place }));
          if (inRange) expected[category] += amount;
        } else if (k < 0.8) {
          movements.push(refund(date, amount, category, { toPocketId: place }));
          if (inRange) expected[category] -= amount;
        } else {
          movements.push(mv({ kind: 'other_income', date, amountCents: amount }));
        }
      }
      const result = spendingByCategory(movements, range);
      expect({ seed, result }).toEqual({ seed, result: expected });
    }
  });
});
