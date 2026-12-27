/**
 * @jest-environment node
 */
import { canSpend, freeBalance, pocketBalance, totalBalance } from './balances';
import type { Movement, MovementKind } from './types';

// Base example of docs/business-rules.md: salary 2 000 €, savings 20 %, fixed costs 900 €.
// All amounts are integer cents.
const START = '2026-11-04';
const FIXED = 1; // "Fixed costs" pocket
const SAVINGS = 2; // "Livret A"
const BUDGET = 3; // "Birthday gift"

let nextId = 1;
/** Builds a movement; each test only states what matters. */
function mv(
  kind: MovementKind,
  amountCents: number,
  opts: { from?: number | null; to?: number | null; date?: string } = {},
): Movement {
  return {
    id: nextId++,
    date: opts.date ?? '2026-11-10',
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

const PLACES: (number | null)[] = [null, FIXED, SAVINGS, BUDGET];

/** A random list of valid movements (D3), some dated before START. */
function randomMovements(rand: () => number): Movement[] {
  const int = (n: number) => Math.floor(rand() * n);
  const pick = <T>(xs: readonly T[]): T => xs[int(xs.length)];
  const count = int(40);
  const list: Movement[] = [];
  for (let i = 0; i < count; i++) {
    const kind = pick<MovementKind>([
      'expense',
      'salary',
      'other_income',
      'refund',
      'transfer',
      'opening',
    ]);
    const amount = 1 + int(300000);
    const day = String(1 + int(28)).padStart(2, '0');
    const month = pick(['10', '11', '12']);
    const date = `2026-${month}-${day}`;
    let from: number | null = null;
    let to: number | null = null;
    if (kind === 'expense') from = pick(PLACES);
    else if (kind === 'transfer') {
      from = pick(PLACES);
      to = pick(PLACES.filter((p) => p !== from));
    } else to = pick(PLACES);
    list.push(mv(kind, amount, { from, to, date }));
  }
  return list;
}

const SEEDS = Array.from({ length: 250 }, (_, i) => 1000 + i);

describe('R1: the app works like an account', () => {
  it('R1: balance 0 € → salary 2,000 € → 2,000 € → expense 30 € → 1,970 €', () => {
    expect(totalBalance([], START)).toBe(0);
    const afterSalary = [mv('salary', 200000)];
    expect(totalBalance(afterSalary, START)).toBe(200000);
    const afterExpense = [...afterSalary, mv('expense', 3000)];
    expect(totalBalance(afterExpense, START)).toBe(197000);
  });

  it('R1: income raises the balance and an expense lowers it, whatever the income kind', () => {
    const list = [
      mv('opening', 10000),
      mv('salary', 200000),
      mv('other_income', 5000),
      mv('refund', 3000),
      mv('expense', 7000),
    ];
    expect(totalBalance(list, START)).toBe(10000 + 200000 + 5000 + 3000 - 7000);
  });

  it('R1: the balance can be negative when expenses exceed income', () => {
    expect(totalBalance([mv('expense', 3000)], START)).toBe(-3000);
    expect(freeBalance([mv('expense', 3000)], START)).toBe(-3000);
  });
});

describe('D3: movement direction', () => {
  const salary = mv('salary', 200000);
  const toFixed = mv('transfer', 90000, { from: null, to: FIXED });
  const rent = mv('expense', 70000, { from: FIXED });

  it('D3: salary 2,000 € into the free balance → balance 2,000 €, free 2,000 €', () => {
    expect(totalBalance([salary], START)).toBe(200000);
    expect(freeBalance([salary], START)).toBe(200000);
  });

  it('D3: transfer 900 € to fixed costs → balance 2,000 €, free 1,100 €, pocket 900 €', () => {
    const list = [salary, toFixed];
    expect(totalBalance(list, START)).toBe(200000);
    expect(freeBalance(list, START)).toBe(110000);
    expect(pocketBalance(list, FIXED, START)).toBe(90000);
  });

  it('D3: rent 700 € from the fixed pocket → balance 1,300 €, free 1,100 €, pocket 200 €', () => {
    const list = [salary, toFixed, rent];
    expect(totalBalance(list, START)).toBe(130000);
    expect(freeBalance(list, START)).toBe(110000);
    expect(pocketBalance(list, FIXED, START)).toBe(20000);
  });

  it('D3: income into a pocket raises the total and that pocket, not the free balance', () => {
    const list = [mv('other_income', 5000, { to: SAVINGS })];
    expect(totalBalance(list, START)).toBe(5000);
    expect(freeBalance(list, START)).toBe(0);
    expect(pocketBalance(list, SAVINGS, START)).toBe(5000);
  });

  it('D3: an opening balance is money coming in, into its place', () => {
    const list = [mv('opening', 80000), mv('opening', 25000, { to: SAVINGS })];
    expect(totalBalance(list, START)).toBe(105000);
    expect(freeBalance(list, START)).toBe(80000);
    expect(pocketBalance(list, SAVINGS, START)).toBe(25000);
  });

  it('D3: a transfer between two pockets changes neither total nor free', () => {
    const list = [
      mv('opening', 60000, { to: BUDGET }),
      mv('transfer', 20000, { from: BUDGET, to: SAVINGS }),
    ];
    expect(totalBalance(list, START)).toBe(60000);
    expect(freeBalance(list, START)).toBe(0);
    expect(pocketBalance(list, BUDGET, START)).toBe(40000);
    expect(pocketBalance(list, SAVINGS, START)).toBe(20000);
  });

  it('D3: budget 60 €, gift 80 € → 60 € from the budget (now 0 €) + 20 € from free (free −20 €)', () => {
    const list = [
      mv('opening', 6000, { to: BUDGET }),
      mv('expense', 6000, { from: BUDGET }),
      mv('expense', 2000),
    ];
    expect(pocketBalance(list, BUDGET, START)).toBe(0);
    expect(freeBalance(list, START)).toBe(-2000);
    expect(totalBalance(list, START)).toBe(-2000);
  });

  it('D3: a pocket that no movement touches is 0', () => {
    expect(pocketBalance([salary, toFixed], 99, START)).toBe(0);
    expect(pocketBalance([], FIXED, START)).toBe(0);
  });

  it('D3: moving money back from a pocket to the free balance', () => {
    const list = [
      salary,
      mv('transfer', 30000, { to: SAVINGS }),
      mv('transfer', 10000, { from: SAVINGS, to: null }),
    ];
    expect(pocketBalance(list, SAVINGS, START)).toBe(20000);
    expect(freeBalance(list, START)).toBe(180000);
    expect(totalBalance(list, START)).toBe(200000);
  });
});

describe('R5 / R26 / R16 through the balances', () => {
  it('R5: rent paid from fixed costs 900 € → 200 €; free balance unchanged', () => {
    const base = [mv('salary', 200000), mv('transfer', 90000, { to: FIXED })];
    const before = freeBalance(base, START);
    const after = [...base, mv('expense', 70000, { from: FIXED })];
    expect(pocketBalance(after, FIXED, START)).toBe(20000);
    expect(freeBalance(after, START)).toBe(before);
  });

  it('R26: Travel 600 € → flight 450 € paid from Travel → Travel 150 €, free unchanged', () => {
    const base = [mv('salary', 200000), mv('transfer', 60000, { to: SAVINGS })];
    const after = [...base, mv('expense', 45000, { from: SAVINGS })];
    expect(pocketBalance(after, SAVINGS, START)).toBe(15000);
    expect(freeBalance(after, START)).toBe(freeBalance(base, START));
  });

  it('R16: creating a budget 60 € lowers the free balance by 60 €', () => {
    const base = [mv('salary', 200000)];
    const after = [...base, mv('transfer', 6000, { to: BUDGET })];
    expect(freeBalance(after, START)).toBe(194000);
    expect(pocketBalance(after, BUDGET, START)).toBe(6000);
  });
});

describe('R6: free balance and can spend', () => {
  it('R6: salary arrives: free balance 2,000 − 900 = 1,100 €', () => {
    const list = [mv('salary', 200000), mv('transfer', 90000, { to: FIXED })];
    expect(freeBalance(list, START)).toBe(110000);
  });

  it('R6: free balance 1,100 €, pending savings 400 € → can spend 700 €', () => {
    expect(canSpend(110000, 40000)).toBe(70000);
  });

  it('R6: can spend can be negative (salary 800 €, fixed 900 € → −100 €)', () => {
    const list = [mv('salary', 80000), mv('transfer', 90000, { to: FIXED })];
    const free = freeBalance(list, START);
    expect(free).toBe(-10000);
    expect(canSpend(free, 0)).toBe(-10000);
  });

  it('R6: with nothing pending, can spend equals the free balance', () => {
    expect(canSpend(85000, 0)).toBe(85000);
  });

  it('R6 (R11 example): free 850 €, pending 150 € → can spend 700 €; Done → 850 €', () => {
    expect(canSpend(85000, 15000)).toBe(70000);
    expect(canSpend(85000, 0)).toBe(85000);
  });

  it('R6 (R11 example): saving 500 € → free 600 €, pending 0 → can spend 600 €', () => {
    expect(canSpend(60000, 0)).toBe(60000);
  });

  it('R6: moving 250 € to savings lowers free but pending drops equally, so can spend stays 700 €', () => {
    const base = [mv('salary', 200000), mv('transfer', 90000, { to: FIXED })];
    const saved = [...base, mv('transfer', 25000, { to: SAVINGS })];
    expect(freeBalance(saved, START)).toBe(85000);
    expect(canSpend(freeBalance(base, START), 40000)).toBe(70000);
    expect(canSpend(freeBalance(saved, START), 15000)).toBe(70000);
  });

  it('R6: a normal expense of 30 € lowers can spend 700 → 670 € (R7)', () => {
    const base = [mv('salary', 200000), mv('transfer', 90000, { to: FIXED })];
    const after = [...base, mv('expense', 3000)];
    expect(canSpend(freeBalance(after, START), 40000)).toBe(67000);
  });
});

describe('R8: what is left carries over, also when negative', () => {
  const cycle1 = [
    mv('salary', 200000, { date: '2026-11-05' }),
    mv('transfer', 90000, { to: FIXED, date: '2026-11-05' }),
  ];
  const newSalary = [
    mv('salary', 200000, { date: '2026-12-05' }),
    mv('transfer', 90000, { to: FIXED, date: '2026-12-05' }),
  ];

  it('R8: 150 € left → new cycle: 150 + (2,000 − 900 − 400) = 850 €', () => {
    // Free balance at the end of cycle 1 is 150 €: 1,100 − 950 spent.
    const endOfCycle1 = [...cycle1, mv('expense', 95000, { date: '2026-11-20' })];
    expect(freeBalance(endOfCycle1, START)).toBe(15000);
    const all = [...endOfCycle1, ...newSalary];
    // Free balance is not reset; the 20 % goal (400 €) is pending on the new cycle only.
    expect(freeBalance(all, START)).toBe(125000);
    expect(canSpend(freeBalance(all, START), 40000)).toBe(85000);
  });

  it('R8: overspent by 100 € → new cycle: −100 + (2,000 − 900 − 400) = 600 €', () => {
    const endOfCycle1 = [...cycle1, mv('expense', 120000, { date: '2026-11-20' })];
    expect(freeBalance(endOfCycle1, START)).toBe(-10000);
    const all = [...endOfCycle1, ...newSalary];
    expect(freeBalance(all, START)).toBe(100000);
    // The goal stays at 400 €: the deficit comes out of can spend, not out of savings.
    expect(canSpend(freeBalance(all, START), 40000)).toBe(60000);
  });

  it('R8: a new salary does not reset the free balance (nothing left → just the new cycle)', () => {
    const all = [...cycle1, mv('expense', 110000, { date: '2026-11-20' }), ...newSalary];
    expect(freeBalance(all, START)).toBe(110000);
  });

  it('R8: a negative free balance stays negative until money arrives', () => {
    const list = [...cycle1, mv('expense', 120000, { date: '2026-11-20' })];
    expect(freeBalance(list, START)).toBe(-10000);
    expect(canSpend(freeBalance(list, START), 0)).toBe(-10000);
  });
});

describe('D1: only movements on or after the start date count', () => {
  it('D1: a movement before the start date is ignored by every balance', () => {
    const list = [
      mv('expense', 5000, { date: '2026-11-03' }),
      mv('other_income', 9000, { to: SAVINGS, date: '2026-10-01' }),
    ];
    expect(totalBalance(list, START)).toBe(0);
    expect(freeBalance(list, START)).toBe(0);
    expect(pocketBalance(list, SAVINGS, START)).toBe(0);
  });

  it('D1: a movement on the start date itself counts', () => {
    const list = [
      mv('opening', 150000, { date: START }),
      mv('opening', 20000, { to: FIXED, date: START }),
    ];
    expect(totalBalance(list, START)).toBe(170000);
    expect(freeBalance(list, START)).toBe(150000);
    expect(pocketBalance(list, FIXED, START)).toBe(20000);
  });

  it('D1: the day after the start date counts, the day before does not', () => {
    const list = [
      mv('other_income', 1000, { date: '2026-11-03' }),
      mv('other_income', 200, { date: '2026-11-05' }),
    ];
    expect(totalBalance(list, START)).toBe(200);
  });

  it('D1: imported history before the start date does not touch balances (R21)', () => {
    const history = Array.from({ length: 85 }, () => mv('expense', 1250, { date: '2026-11-02' }));
    const real = [mv('opening', 100000, { date: START })];
    expect(totalBalance([...history, ...real], START)).toBe(100000);
    expect(freeBalance([...history, ...real], START)).toBe(100000);
  });

  it('D1: an empty list gives 0 everywhere', () => {
    expect(totalBalance([], START)).toBe(0);
    expect(freeBalance([], START)).toBe(0);
    expect(pocketBalance([], SAVINGS, START)).toBe(0);
  });

  it('D1: list order does not matter', () => {
    const list = [
      mv('salary', 200000, { date: '2026-11-05' }),
      mv('transfer', 90000, { to: FIXED, date: '2026-11-05' }),
      mv('expense', 3000, { date: '2026-11-06' }),
    ];
    const reversed = [...list].reverse();
    expect(totalBalance(reversed, START)).toBe(totalBalance(list, START));
    expect(freeBalance(reversed, START)).toBe(freeBalance(list, START));
    expect(pocketBalance(reversed, FIXED, START)).toBe(pocketBalance(list, FIXED, START));
  });
});

describe('R9: golden rule', () => {
  it('R9: when the salary arrives: 2,000 = 1,100 (free) + 900 (fixed)', () => {
    const list = [mv('salary', 200000), mv('transfer', 90000, { to: FIXED })];
    expect(totalBalance(list, START)).toBe(200000);
    expect(freeBalance(list, START) + pocketBalance(list, FIXED, START)).toBe(200000);
    expect(freeBalance(list, START)).toBe(110000);
    expect(pocketBalance(list, FIXED, START)).toBe(90000);
  });

  it('R9: holds when the free balance is negative', () => {
    const list = [mv('salary', 80000), mv('transfer', 90000, { to: FIXED }), mv('expense', 5000)];
    const sum =
      freeBalance(list, START) +
      pocketBalance(list, FIXED, START) +
      pocketBalance(list, SAVINGS, START) +
      pocketBalance(list, BUDGET, START);
    expect(totalBalance(list, START)).toBe(sum);
  });

  it('R9 property: total = free + all pockets for 250 random movement lists', () => {
    for (const seed of SEEDS) {
      const list = randomMovements(mulberry32(seed));
      const total = totalBalance(list, START);
      const sum =
        freeBalance(list, START) +
        pocketBalance(list, FIXED, START) +
        pocketBalance(list, SAVINGS, START) +
        pocketBalance(list, BUDGET, START);
      if (total !== sum) {
        throw new Error(`R9 broken for seed ${seed}: total ${total} != free + pockets ${sum}`);
      }
    }
  });

  it('R1/D3 property: total = incoming − expenses of the counted movements, any list', () => {
    for (const seed of SEEDS) {
      const list = randomMovements(mulberry32(seed));
      let expected = 0;
      for (const m of list) {
        if (m.date < START) continue;
        if (m.kind === 'expense') expected -= m.amountCents;
        else if (m.kind !== 'transfer') expected += m.amountCents;
      }
      const total = totalBalance(list, START);
      if (total !== expected) {
        throw new Error(`R1/D3 broken for seed ${seed}: total ${total} != expected ${expected}`);
      }
    }
  });

  it('D1 property: dropping the movements before the start date changes nothing', () => {
    for (const seed of SEEDS) {
      const list = randomMovements(mulberry32(seed));
      const counted = list.filter((m) => m.date >= START);
      const same =
        totalBalance(list, START) === totalBalance(counted, START) &&
        freeBalance(list, START) === freeBalance(counted, START) &&
        pocketBalance(list, SAVINGS, START) === pocketBalance(counted, SAVINGS, START);
      if (!same) throw new Error(`D1 broken for seed ${seed}`);
    }
  });

  it('R6 property: can spend = free balance − pending savings, any numbers', () => {
    for (const seed of SEEDS) {
      const rand = mulberry32(seed);
      const free = Math.floor(rand() * 2000000) - 1000000;
      const pending = Math.floor(rand() * 100000);
      if (canSpend(free, pending) !== free - pending) {
        throw new Error(`R6 broken for seed ${seed}: canSpend(${free}, ${pending})`);
      }
    }
  });
});
