/**
 * @jest-environment node
 */
import { spendingByCategory } from './categories';
import type { Category, CycleRange, IsoDate, Movement } from './types';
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
    // AMBIGUOUS: R14 does not say whether a category may go below 0 (refund in a later cycle than its expense).
    // Literal reading: plain subtraction, no clamping at 0.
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
