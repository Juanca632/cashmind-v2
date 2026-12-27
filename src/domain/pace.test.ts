/**
 * @jest-environment node
 */
import { paceChart, spendingPace } from './pace';
import type { PaceInput } from './pace';
import type { Category, CycleRange, IsoDate, Movement } from './types';
import { CATEGORIES } from './types';

const RANGE: CycleRange = { start: '2026-11-25', nextStart: null };
const FIXED_POCKET = 7;
const BUDGET_POCKET = 8;
const SAVINGS_POCKET = 9;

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
/** An expense paid from the free balance. */
function expense(date: IsoDate, amountCents: number, extra: Partial<Movement> = {}): Movement {
  return mv({ kind: 'expense', date, amountCents, category: 'other', ...extra });
}
/** A refund into the free balance. */
function refund(date: IsoDate, amountCents: number, extra: Partial<Movement> = {}): Movement {
  return mv({ kind: 'refund', date, amountCents, category: 'other', ...extra });
}

function input(over: Partial<PaceInput> = {}): PaceInput {
  return {
    movements: [],
    range: RANGE,
    today: '2026-12-08',
    canSpendCents: 31000,
    ...over,
  };
}

describe('R20: example, can spend 700 €, day 14 of 30', () => {
  const pace = () =>
    spendingPace(input({ movements: [expense('2026-12-01', 39000)], canSpendCents: 31000 }));

  it('R20: estimated end is 25 Dec, 30 days, today is day 14', () => {
    const p = pace();
    expect(p.estimatedEnd).toBe('2026-12-25');
    expect(p.totalDays).toBe(30);
    expect(p.dayNumber).toBe(14);
  });

  it('R20: spent 390 € + 310 € left: the line ends at 700 €', () => {
    const p = pace();
    expect(p.spentCents).toBe(39000);
    expect(p.lineEndCents).toBe(70000);
  });

  it('R20: expected today is ~327 € (700 × 14 / 30)', () => {
    // AMBIGUOUS: R20 says "~327 €"; 70000 × 14 / 30 = 32666.67 cents. Read as rounded to the nearest cent.
    expect(pace().expectedCents).toBe(32667);
  });

  it('R20: 390 € is +19 % over the line: red', () => {
    expect(pace().status).toBe('red');
  });

  it('R20: 310 € left / 16 days = "~19 € a day" (rounded down to the cent: 19.37 €)', () => {
    expect(pace().perDayCents).toBe(1937);
    expect(pace().salaryLate).toBe(false);
  });
});

describe('R20: status thresholds (line 200 €, day 15 of 30, expected 100 €)', () => {
  const today = '2026-12-09';
  const run = (spent: number, can: number) =>
    spendingPace(input({ today, movements: [expense('2026-12-02', spent)], canSpendCents: can }));

  it('R20: dayNumber 15 and expected 100 € on the 9 Dec fixture', () => {
    const p = run(10000, 10000);
    expect(p.dayNumber).toBe(15);
    expect(p.expectedCents).toBe(10000);
  });

  it('R20: below the line is green', () => {
    expect(run(5000, 15000).status).toBe('green');
  });

  it('R20: exactly on the line is green', () => {
    expect(run(10000, 10000).status).toBe('green');
  });

  it('R20: just above the line is yellow', () => {
    expect(run(10500, 9500).status).toBe('yellow');
  });

  it('R20: exactly +10 % is yellow (up to +10 %)', () => {
    // spent 110 €, can spend 90 €: line end 200 €, expected 100 €, spent = 110 %.
    expect(run(11000, 9000).status).toBe('yellow');
  });

  it('R20: more than +10 % is red', () => {
    expect(run(12000, 8000).status).toBe('red');
  });

  it('R20: nothing spent is green', () => {
    expect(run(0, 20000).status).toBe('green');
  });
});

describe('R20, R22: which spending counts for the pace', () => {
  it('R22: rent 700 € (fixed pocket) + groceries 120 € (free balance): only the 120 € count', () => {
    const p = spendingPace(
      input({
        movements: [
          expense('2026-11-30', 70000, { category: 'housing', fromPocketId: FIXED_POCKET }),
          expense('2026-12-03', 12000, { category: 'groceries' }),
        ],
        canSpendCents: 50000,
      }),
    );
    expect(p.spentCents).toBe(12000);
    expect(p.lineEndCents).toBe(62000);
  });

  it('R20: a payment from a budget pocket does not count', () => {
    const p = spendingPace(
      input({ movements: [expense('2026-12-03', 4000, { fromPocketId: BUDGET_POCKET })] }),
    );
    expect(p.spentCents).toBe(0);
  });

  it('R20: a move to savings does not count', () => {
    const p = spendingPace(
      input({
        movements: [
          mv({
            kind: 'transfer',
            date: '2026-12-03',
            amountCents: 20000,
            toPocketId: SAVINGS_POCKET,
          }),
        ],
      }),
    );
    expect(p.spentCents).toBe(0);
  });

  it('R20: income and opening balances do not count', () => {
    const p = spendingPace(
      input({
        movements: [
          mv({ kind: 'salary', date: '2026-11-25', amountCents: 200000 }),
          mv({ kind: 'other_income', date: '2026-12-02', amountCents: 5000 }),
          mv({ kind: 'opening', date: '2026-11-25', amountCents: 100000 }),
        ],
      }),
    );
    expect(p.spentCents).toBe(0);
  });

  it('R20: the part of a fixed cost its pocket could not cover (paid from the free balance) counts', () => {
    const p = spendingPace(
      input({
        movements: [
          expense('2026-11-30', 60000, { category: 'housing', fromPocketId: FIXED_POCKET }),
          expense('2026-11-30', 10000, { category: 'housing', fixedExpenseId: 1 }),
        ],
      }),
    );
    expect(p.spentCents).toBe(10000);
  });

  it('R20: a refund into the free balance is subtracted', () => {
    const p = spendingPace(
      input({
        movements: [
          expense('2026-12-02', 6000, { category: 'eating_out' }),
          refund('2026-12-03', 3000, { category: 'eating_out' }),
        ],
      }),
    );
    expect(p.spentCents).toBe(3000);
  });

  it('R20: a refund into a pocket is not subtracted', () => {
    const p = spendingPace(
      input({
        movements: [
          expense('2026-12-02', 6000),
          refund('2026-12-03', 3000, { toPocketId: BUDGET_POCKET }),
        ],
      }),
    );
    expect(p.spentCents).toBe(6000);
  });

  it('R20: spending before the cycle start is ignored', () => {
    const p = spendingPace(input({ movements: [expense('2026-11-24', 9000)] }));
    expect(p.spentCents).toBe(0);
  });

  it('R20: spending on the start day itself counts (day 1)', () => {
    const p = spendingPace(input({ movements: [expense('2026-11-25', 9000)] }));
    expect(p.spentCents).toBe(9000);
    expect(p.points[0]).toEqual({ date: '2026-11-25', spentCents: 9000 });
  });
});

describe('R20: chart points', () => {
  it('R20: one cumulative point per day from the start to today', () => {
    const p = spendingPace(
      input({
        today: '2026-11-28',
        movements: [
          expense('2026-11-25', 1000),
          expense('2026-11-27', 2000),
          expense('2026-11-27', 500),
        ],
      }),
    );
    expect(p.points).toEqual([
      { date: '2026-11-25', spentCents: 1000 },
      { date: '2026-11-26', spentCents: 1000 },
      { date: '2026-11-27', spentCents: 3500 },
      { date: '2026-11-28', spentCents: 3500 },
    ]);
    expect(p.spentCents).toBe(3500);
  });

  it('R20: on the start day there is a single point', () => {
    const p = spendingPace(input({ today: '2026-11-25', movements: [] }));
    expect(p.dayNumber).toBe(1);
    expect(p.points).toEqual([{ date: '2026-11-25', spentCents: 0 }]);
  });

  it('R20: a refund lowers the cumulative line on its day', () => {
    const p = spendingPace(
      input({
        today: '2026-11-27',
        movements: [expense('2026-11-25', 5000), refund('2026-11-26', 2000)],
      }),
    );
    expect(p.points.map((x) => x.spentCents)).toEqual([5000, 3000, 3000]);
  });
});

describe('R20: estimated end, days left and "~X € a day"', () => {
  it('R20: 31 Jan start gives 28 Feb (28 days)', () => {
    const p = spendingPace(
      input({ range: { start: '2027-01-31', nextStart: null }, today: '2027-02-01' }),
    );
    expect(p.estimatedEnd).toBe('2027-02-28');
    expect(p.totalDays).toBe(28);
    expect(p.dayNumber).toBe(2);
  });

  it('R20: day 1: days left = 29, per day = can spend / 29 rounded down', () => {
    const p = spendingPace(input({ today: '2026-11-25', canSpendCents: 30000 }));
    expect(p.perDayCents).toBe(1034); // 30000 / 29 = 1034.48
  });

  it('R20: rounds down, never up (100 cents over 3 days = 33)', () => {
    // Day 27 of 30: 3 days left.
    const p = spendingPace(input({ today: '2026-12-21', canSpendCents: 100 }));
    expect(p.dayNumber).toBe(27);
    expect(p.perDayCents).toBe(33);
  });

  it('R20: on the last day (day 30, 24 Dec) per day is everything I have left', () => {
    const p = spendingPace(input({ today: '2026-12-24', canSpendCents: 12345 }));
    expect(p.dayNumber).toBe(30);
    expect(p.perDayCents).toBe(12345);
    expect(p.salaryLate).toBe(false);
  });

  it('R20: can spend 0 gives 0 a day', () => {
    expect(spendingPace(input({ canSpendCents: 0 })).perDayCents).toBe(0);
  });

  it('R20: negative can spend: the line ends below what was spent, no crash', () => {
    const p = spendingPace(
      input({ movements: [expense('2026-12-01', 10000)], canSpendCents: -4000 }),
    );
    expect(p.lineEndCents).toBe(6000);
  });
});

describe('Edge case: the salary does not arrive, or arrives late', () => {
  it('Edge: on the estimated end (25 Dec) the salary is late and per day is null', () => {
    const p = spendingPace(input({ today: '2026-12-25', canSpendCents: 31000 }));
    expect(p.salaryLate).toBe(true);
    expect(p.perDayCents).toBeNull();
  });

  it('Edge: days after the estimated end are still late, money fields unchanged by lateness', () => {
    const p = spendingPace(
      input({
        today: '2027-01-10',
        movements: [expense('2026-12-01', 39000)],
        canSpendCents: 31000,
      }),
    );
    expect(p.salaryLate).toBe(true);
    expect(p.perDayCents).toBeNull();
    expect(p.spentCents).toBe(39000);
    expect(p.lineEndCents).toBe(70000);
  });

  it('Edge: the day before the estimated end is not late', () => {
    const p = spendingPace(input({ today: '2026-12-24' }));
    expect(p.salaryLate).toBe(false);
    expect(p.perDayCents).not.toBeNull();
  });
});

describe('R20: a negative can spend and a late salary never look fine', () => {
  const spent = (cents: number, can: number, today: IsoDate) =>
    spendingPace(input({ today, movements: [expense('2026-12-01', cents)], canSpendCents: can }));

  it('R20: spent 800 €, can spend −100 €, 3 days late: the line stays at 700 €, red', () => {
    const p = spent(80000, -10000, '2026-12-28');
    expect(p.expectedCents).toBe(70000);
    expect(p.status).toBe('red');
    expect(p.overspent).toBe(true);
  });

  it('R20: spent 650 €, can spend 50 €, 3 days late: green', () => {
    const p = spent(65000, 5000, '2026-12-28');
    expect(p.expectedCents).toBe(70000);
    expect(p.status).toBe('green');
    expect(p.overspent).toBe(false);
  });

  it('R20: last day, spent 700.01 € and can spend −0.01 €: red', () => {
    expect(spent(70001, -1, '2026-12-24').status).toBe('red');
  });

  it('R20: refunds above the spending do not hide a negative can spend', () => {
    const p = spendingPace(
      input({ movements: [refund('2026-12-01', 6000)], canSpendCents: -5000 }),
    );
    expect(p.status).toBe('red');
    expect(p.perDayCents).toBeNull();
  });
});

describe('R20: the date of the phone goes back after recording an expense', () => {
  it('the expense still counts, as spent today', () => {
    const p = spendingPace(
      input({ today: '2026-12-07', movements: [expense('2026-12-08', 39000)] }),
    );
    expect(p.lineEndCents).toBe(70000);
    expect(p.status).toBe('red');
    expect(p.points.at(-1)).toEqual({ date: '2026-12-07', spentCents: 39000 });
  });
});

describe('F7: the sentence that goes with the status', () => {
  const allowance = (canSpendCents: number, today: IsoDate = '2026-12-08') =>
    spendingPace(input({ today, canSpendCents })).allowance;

  it.each([
    ['R20: 310 € / 16 days: ~19 €', 31000, { kind: 'per_day', cents: 1900 }],
    ['refund of 60 €: 370 € / 16: ~23 €', 37000, { kind: 'per_day', cents: 2300 }],
    ['"Done" with 400 € pending: 710 € / 16: ~44 €', 71000, { kind: 'per_day', cents: 4400 }],
    ['other income 50 €: 360 € / 16: ~22 €', 36000, { kind: 'per_day', cents: 2200 }],
    ['exactly 1 € a day', 1600, { kind: 'per_day', cents: 100 }],
    ['below 1 € it keeps the cents: 5 € / 16: 0.31 €', 500, { kind: 'per_day', cents: 31 }],
    ['one cent a day', 16, { kind: 'per_day', cents: 1 }],
    ['less than one cent a day', 15, { kind: 'nothing' }],
    ['0 €', 0, { kind: 'nothing' }],
    ['−50 €', -5000, { kind: 'overspent' }],
  ])('%s', (_name, canSpendCents, expected) => {
    expect(allowance(canSpendCents)).toEqual(expected);
  });

  it('on the last day it is all that is left', () => {
    expect(allowance(4075, '2026-12-24')).toEqual({ kind: 'last_day', cents: 4000 });
    expect(allowance(75, '2026-12-24')).toEqual({ kind: 'last_day', cents: 75 });
    expect(allowance(0, '2026-12-24')).toEqual({ kind: 'nothing' });
  });

  it.each([5000, 0, -5000])('late with can spend %d: only says that it is late', (cents) => {
    expect(allowance(cents, '2026-12-25')).toEqual({ kind: 'late' });
  });
});

describe('F7: the chart', () => {
  const chart = (over: Partial<PaceInput>) => paceChart(spendingPace(input(over)));

  it('R20: 390 € of 700 € on day 14 of 30', () => {
    const { spent, line, endDate } = chart({ movements: [expense('2026-12-01', 39000)] });
    expect(endDate).toBe('2026-12-25');
    expect(line).toEqual([
      { x: 0, y: 0 },
      { x: 1, y: 1 },
    ]);
    // The start, and one point per day.
    expect(spent).toHaveLength(15);
    expect(spent[0]).toEqual({ x: 0, y: 0 });
    expect(spent[6]).toEqual({ x: 6 / 30, y: 0 });
    expect(spent[7]).toEqual({ x: 7 / 30, y: 39000 / 70000 });
    expect(spent[14]).toEqual({ x: 14 / 30, y: 39000 / 70000 });
  });

  it('the first day is one segment', () => {
    const { spent } = chart({
      today: '2026-11-25',
      movements: [expense('2026-11-25', 6000)],
      canSpendCents: 64000,
    });
    expect(spent).toEqual([
      { x: 0, y: 0 },
      { x: 1 / 30, y: 6000 / 70000 },
    ]);
  });

  it('spending more than the plan: the spending is the top, and the line ends below', () => {
    const { spent, line } = chart({
      movements: [expense('2026-12-01', 80000)],
      canSpendCents: -10000,
    });
    expect(spent.at(-1)!.y).toBe(1);
    expect(line.at(-1)).toEqual({ x: 1, y: 70000 / 80000 });
  });

  it('a peak before a refund also fits', () => {
    const { spent, line } = chart({
      movements: [expense('2026-12-01', 80000), refund('2026-12-03', 70000)],
      canSpendCents: 10000,
    });
    expect(Math.max(...spent.map(({ y }) => y))).toBe(1);
    expect(line.at(-1)!.y).toBe(20000 / 80000);
  });

  it('late: it reaches today, and the line goes on flat', () => {
    const { spent, line, endDate } = chart({
      today: '2026-12-28',
      movements: [expense('2026-12-01', 65000)],
      canSpendCents: 5000,
    });
    expect(endDate).toBe('2026-12-28');
    expect(line).toEqual([
      { x: 0, y: 0 },
      { x: 30 / 34, y: 1 },
      { x: 1, y: 1 },
    ]);
    expect(spent.at(-1)).toEqual({ x: 1, y: 65000 / 70000 });
  });

  it('amounts below 0 are drawn at 0, and nothing at all is not divided by 0', () => {
    const below = chart({ movements: [refund('2026-12-01', 6000)], canSpendCents: 1000 });
    const nothing = chart({ canSpendCents: 0 });
    for (const { spent, line } of [below, nothing]) {
      expect([...spent, ...line].every(({ y }) => y === 0)).toBe(true);
    }
  });
});

describe('F7: properties of the status and the chart', () => {
  it('SC-003: never green or yellow below 0; the spending is over the line unless green', () => {
    for (let seed = 1; seed <= 500; seed++) {
      const rnd = mulberry32(seed);
      const int = (n: number) => Math.floor(rnd() * n);
      const todayOffset = int(45);
      const movements = Array.from({ length: int(12) }, () =>
        (rnd() < 0.8 ? expense : refund)(dayOf(int(todayOffset + 1)), 1 + int(30000)),
      );
      const canSpendCents = int(150000) - 50000;
      const p = spendingPace(input({ today: dayOf(todayOffset), movements, canSpendCents }));
      if (canSpendCents < 0) expect({ seed, v: p.status }).toEqual({ seed, v: 'red' });
      const { spent, line } = paceChart(p);
      const points = [...spent, ...line];
      const inside = points.every(({ x, y }) => x >= 0 && x <= 1 && y >= 0 && y <= 1);
      expect({ seed, inside }).toEqual({ seed, inside: true });
      if (canSpendCents < 0 || p.lineEndCents <= 0) continue;
      const now = spent.at(-1)!;
      const over = now.y > line[1].y * Math.min(1, now.x / line[1].x) + 1e-9;
      expect({ seed, over }).toEqual({ seed, over: p.status !== 'green' });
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

const START = '2026-11-25';
function dayOf(offset: number): IsoDate {
  const d = new Date(Date.UTC(2026, 10, 25 + offset));
  return d.toISOString().slice(0, 10);
}

describe('R20, R22: properties over random movements', () => {
  const RUNS = 250;

  it(`R20: pace counts exactly free-balance expenses minus free-balance refunds (${RUNS} lists)`, () => {
    for (let seed = 1; seed <= RUNS; seed++) {
      const rnd = mulberry32(seed);
      const int = (n: number) => Math.floor(rnd() * n);
      const todayOffset = int(30); // 0..29: never late
      const today = dayOf(todayOffset);
      const movements: Movement[] = [];
      let expected = 0;
      const n = int(15);
      for (let i = 0; i < n; i++) {
        const offset = int(todayOffset + 4) - 3; // some before the start
        const date = dayOf(offset);
        const amount = 1 + int(50000);
        const fromFree = rnd() < 0.6;
        const category: Category = CATEGORIES[int(CATEGORIES.length)];
        const inCycle = offset >= 0 && offset <= todayOffset;
        if (rnd() < 0.7) {
          movements.push(
            expense(date, amount, { category, fromPocketId: fromFree ? null : FIXED_POCKET }),
          );
          if (fromFree && inCycle) expected += amount;
        } else {
          movements.push(
            refund(date, amount, { category, toPocketId: fromFree ? null : BUDGET_POCKET }),
          );
          if (fromFree && inCycle) expected -= amount;
        }
      }
      const canSpendCents = int(200000) - 20000;
      const p = spendingPace({
        movements,
        range: { start: START, nextStart: null },
        today,
        canSpendCents,
      });
      const msg = `seed ${seed}`;
      expect({ seed, spent: p.spentCents }).toEqual({ seed, spent: expected });
      expect({ seed, v: p.lineEndCents }).toEqual({ seed, v: expected + canSpendCents });
      expect({ seed, v: p.points.length }).toEqual({ seed, v: todayOffset + 1 });
      expect({ seed, v: p.points[p.points.length - 1].spentCents }).toEqual({ seed, v: expected });
      expect({ seed, v: p.dayNumber }).toEqual({ seed, v: todayOffset + 1 });
      expect({ seed, v: p.salaryLate }).toEqual({ seed, v: false });
      if (canSpendCents >= 0) {
        const daysLeft = p.totalDays - p.dayNumber;
        const perDay = p.perDayCents as number;
        if (daysLeft === 0) expect({ seed, v: perDay }).toEqual({ seed, v: canSpendCents });
        else {
          // rounded down: perDay × daysLeft <= can spend < (perDay + 1) × daysLeft
          expect(perDay * daysLeft <= canSpendCents).toBe(true);
          expect(canSpendCents < (perDay + 1) * daysLeft).toBe(true);
        }
      }
      void msg;
    }
  });
});
