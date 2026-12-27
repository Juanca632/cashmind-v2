/**
 * @jest-environment node
 */
import { totalBalance } from './balances';
import { EARLIEST_DATE } from './dates';
import {
  RECORDABLE_KINDS,
  balanceEffect,
  currentCycle,
  isInPreviousCycle,
  needsCategory,
  validateMovement,
  type MovementFields,
} from './movementRules';
import { CATEGORIES, MOVEMENT_KINDS } from './types';
import type { Category, Cycle, IsoDate, Movement, MovementKind } from './types';

// Small seeded generator (mulberry32) so a failing property run can be reproduced.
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

let nextId = 1;
function mv(over: Partial<Movement> = {}): Movement {
  return {
    id: nextId++,
    date: '2026-12-01',
    kind: 'expense',
    amountCents: 1000,
    fromPocketId: null,
    toPocketId: null,
    category: 'other',
    note: null,
    fixedExpenseId: null,
    fixedPaymentId: null,
    budgetId: null,
    cycleId: null,
    ...over,
  };
}

function cycle(id: number, startDate: IsoDate): Cycle {
  return {
    id,
    salaryMovementId: id,
    startDate,
    savingsPercent: 20,
    goalCents: 40000,
    fixedReservedCents: 90000,
    savingsDone: false,
  };
}

function fields(over: Partial<MovementFields> = {}): MovementFields {
  return { kind: 'expense', amountCents: 3000, date: '2026-12-12', category: 'groceries', ...over };
}

const TODAY = '2026-12-12';

describe('RECORDABLE_KINDS', () => {
  it('R12: the hand-recorded kinds are expense, salary, other income and refund', () => {
    expect([...RECORDABLE_KINDS].sort()).toEqual(
      ['expense', 'other_income', 'refund', 'salary'].sort(),
    );
  });

  it('R12: transfers and openings are not recordable by hand', () => {
    expect(RECORDABLE_KINDS).not.toContain('transfer');
    expect(RECORDABLE_KINDS).not.toContain('opening');
  });
});

describe('needsCategory', () => {
  it('R22: expenses and refunds have a category', () => {
    expect(needsCategory('expense')).toBe(true);
    expect(needsCategory('refund')).toBe(true);
  });

  it('R22: salary, other income, transfer and opening have none', () => {
    expect(needsCategory('salary')).toBe(false);
    expect(needsCategory('other_income')).toBe(false);
    expect(needsCategory('transfer')).toBe(false);
    expect(needsCategory('opening')).toBe(false);
  });
});

describe('validateMovement', () => {
  it('R22: expense 120 € Groceries is valid', () => {
    expect(validateMovement(fields({ amountCents: 12000, category: 'groceries' }), TODAY)).toEqual(
      {},
    );
  });

  it('R12: a salary of 2,000 € with no category is valid', () => {
    expect(
      validateMovement(fields({ kind: 'salary', amountCents: 200000, category: null }), TODAY),
    ).toEqual({});
  });

  it('R12: other income and refund (with its category) are valid', () => {
    expect(validateMovement(fields({ kind: 'other_income', category: null }), TODAY)).toEqual({});
    expect(validateMovement(fields({ kind: 'refund', category: 'leisure' }), TODAY)).toEqual({});
  });

  it('D3: an amount that is not valid text (null) is invalid', () => {
    expect(validateMovement(fields({ amountCents: null }), TODAY)).toEqual({ amount: 'invalid' });
  });

  it('D3: an amount of 0 is invalid', () => {
    expect(validateMovement(fields({ amountCents: 0 }), TODAY)).toEqual({ amount: 'invalid' });
  });

  it('D3: a negative amount is invalid', () => {
    expect(validateMovement(fields({ amountCents: -1000 }), TODAY)).toEqual({ amount: 'invalid' });
  });

  it('D3: an amount with a fraction of a cent is invalid', () => {
    expect(validateMovement(fields({ amountCents: 10.5 }), TODAY)).toEqual({ amount: 'invalid' });
  });

  it('D3: 1 cent is the smallest valid amount', () => {
    expect(validateMovement(fields({ amountCents: 1 }), TODAY)).toEqual({});
  });

  it('R28: today is 12 Dec: an expense dated 14 Dec is in the future', () => {
    expect(validateMovement(fields({ date: '2026-12-14' }), '2026-12-12')).toEqual({
      date: 'future',
    });
  });

  it('R28: a movement dated today is valid', () => {
    expect(validateMovement(fields({ date: '2026-12-12' }), '2026-12-12')).toEqual({});
  });

  it('R28: tomorrow is in the future, yesterday is valid', () => {
    expect(validateMovement(fields({ date: '2026-12-13' }), '2026-12-12')).toEqual({
      date: 'future',
    });
    expect(validateMovement(fields({ date: '2026-12-11' }), '2026-12-12')).toEqual({});
  });

  it('R28: the comparison crosses month and year boundaries', () => {
    expect(validateMovement(fields({ date: '2027-01-01' }), '2026-12-31')).toEqual({
      date: 'future',
    });
    expect(validateMovement(fields({ date: '2026-12-31' }), '2027-01-01')).toEqual({});
  });

  it('R28: a very old date is valid', () => {
    expect(validateMovement(fields({ date: EARLIEST_DATE }), TODAY)).toEqual({});
  });

  it('R22: an expense without category needs one', () => {
    expect(validateMovement(fields({ kind: 'expense', category: null }), TODAY)).toEqual({
      category: 'required',
    });
  });

  it('R22: a refund without category needs one', () => {
    expect(validateMovement(fields({ kind: 'refund', category: null }), TODAY)).toEqual({
      category: 'required',
    });
  });

  it('R22: income (salary, other income) with a category is not allowed', () => {
    expect(validateMovement(fields({ kind: 'salary', category: 'housing' }), TODAY)).toEqual({
      category: 'not_allowed',
    });
    expect(validateMovement(fields({ kind: 'other_income', category: 'other' }), TODAY)).toEqual({
      category: 'not_allowed',
    });
  });

  it('R22: a transfer or an opening with a category is not allowed', () => {
    expect(validateMovement(fields({ kind: 'transfer', category: 'other' }), TODAY)).toEqual({
      category: 'not_allowed',
    });
    expect(validateMovement(fields({ kind: 'opening', category: 'other' }), TODAY)).toEqual({
      category: 'not_allowed',
    });
  });

  it('R22: a transfer or an opening without category is valid', () => {
    expect(validateMovement(fields({ kind: 'transfer', category: null }), TODAY)).toEqual({});
    expect(validateMovement(fields({ kind: 'opening', category: null }), TODAY)).toEqual({});
  });

  it('contract: one entry per wrong field, all reported together', () => {
    expect(
      validateMovement(
        fields({ kind: 'expense', amountCents: null, date: '2026-12-20', category: null }),
        TODAY,
      ),
    ).toEqual({ amount: 'invalid', date: 'future', category: 'required' });
  });

  it('property: errors match the rules for random fields (R22, R28, D3)', () => {
    for (let seed = 1; seed <= 300; seed++) {
      const rand = mulberry32(seed);
      for (let i = 0; i < 20; i++) {
        const kind = MOVEMENT_KINDS[Math.floor(rand() * MOVEMENT_KINDS.length)];
        const amountPick = rand();
        const amountCents =
          amountPick < 0.15
            ? null
            : amountPick < 0.3
              ? -Math.floor(rand() * 1000)
              : amountPick < 0.4
                ? 0
                : 1 + Math.floor(rand() * 500000);
        const day = 1 + Math.floor(rand() * 28);
        const date = `2026-12-${String(day).padStart(2, '0')}`;
        const category: Category | null =
          rand() < 0.5 ? null : CATEGORIES[Math.floor(rand() * CATEGORIES.length)];
        const today = '2026-12-14';
        const f: MovementFields = { kind, amountCents, date, category };

        const expected: Record<string, string> = {};
        if (amountCents === null || amountCents <= 0) expected.amount = 'invalid';
        if (date > today) expected.date = 'future';
        const needs = kind === 'expense' || kind === 'refund';
        if (needs && category === null) expected.category = 'required';
        if (!needs && category !== null) expected.category = 'not_allowed';

        const actual = validateMovement(f, today);
        if (JSON.stringify(sortKeys(actual)) !== JSON.stringify(sortKeys(expected))) {
          throw new Error(
            `seed ${seed}: ${JSON.stringify(f)} expected ${JSON.stringify(expected)} got ${JSON.stringify(actual)}`,
          );
        }
      }
    }
  });
});

function sortKeys(o: object): object {
  return Object.fromEntries(Object.entries(o).sort(([a], [b]) => a.localeCompare(b)));
}

describe('balanceEffect', () => {
  const START = '2026-01-01';

  it('R27: correcting a November expense from 50 € to 15 € changes the balance by +35 €', () => {
    const before = mv({ date: '2026-11-10', amountCents: 5000 });
    const after = { ...before, amountCents: 1500 };
    expect(balanceEffect(before, after, START)).toBe(3500);
  });

  it('R27: correcting an expense from 15 € to 50 € changes the balance by −35 €', () => {
    const before = mv({ date: '2026-11-10', amountCents: 1500 });
    const after = { ...before, amountCents: 5000 };
    expect(balanceEffect(before, after, START)).toBe(-3500);
  });

  it('R27: deleting a 50 € expense gives the money back: +50 €', () => {
    const before = mv({ date: '2026-11-10', amountCents: 5000 });
    expect(balanceEffect(before, null, START)).toBe(5000);
  });

  it('R1: deleting a 2,000 € salary lowers the balance by 2,000 €', () => {
    const before = mv({
      kind: 'salary',
      date: '2026-11-25',
      amountCents: 200000,
      category: null,
    });
    expect(balanceEffect(before, null, START)).toBe(-200000);
  });

  it('D2: changing the amount of a salary from 2,000 € to 2,200 € gives +200 €', () => {
    const before = mv({
      kind: 'salary',
      date: '2026-11-25',
      amountCents: 200000,
      category: null,
    });
    expect(balanceEffect(before, { ...before, amountCents: 220000 }, START)).toBe(20000);
  });

  it('R1: income kinds raise the balance, so deleting them lowers it', () => {
    for (const kind of ['other_income', 'refund', 'opening'] as const) {
      const before = mv({
        kind,
        date: '2026-11-10',
        amountCents: 700,
        category: kind === 'refund' ? 'other' : null,
      });
      expect(balanceEffect(before, null, START)).toBe(-700);
    }
  });

  it('D3: an expense paid from a pocket also lowers the total balance', () => {
    const before = mv({ date: '2026-11-10', amountCents: 70000, fromPocketId: 5 });
    expect(balanceEffect(before, null, START)).toBe(70000);
  });

  it('D3: deleting a transfer does not change the total balance', () => {
    const before = mv({
      kind: 'transfer',
      date: '2026-11-10',
      amountCents: 90000,
      fromPocketId: null,
      toPocketId: 5,
      category: null,
    });
    expect(balanceEffect(before, null, START)).toBe(0);
  });

  it('D3: changing the amount of a transfer does not change the total balance', () => {
    const before = mv({
      kind: 'transfer',
      date: '2026-11-10',
      amountCents: 90000,
      toPocketId: 5,
      category: null,
    });
    expect(balanceEffect(before, { ...before, amountCents: 50000 }, START)).toBe(0);
  });

  it('R27: changing an expense into a refund of the same amount changes the balance by twice the amount', () => {
    const before = mv({ date: '2026-11-10', amountCents: 3000 });
    expect(balanceEffect(before, { ...before, kind: 'refund' }, START)).toBe(6000);
  });

  it('D1: a movement dated before the start date has no effect when edited', () => {
    const before = mv({ date: '2025-12-31', amountCents: 5000 });
    expect(balanceEffect(before, { ...before, amountCents: 1500 }, START)).toBe(0);
  });

  it('D1: a movement dated before the start date has no effect when deleted', () => {
    const before = mv({ date: '2025-12-31', amountCents: 5000 });
    expect(balanceEffect(before, null, START)).toBe(0);
  });

  it('D1: a movement dated on the start date counts', () => {
    const before = mv({ date: '2026-01-01', amountCents: 5000 });
    expect(balanceEffect(before, null, START)).toBe(5000);
  });

  it('D1: moving an expense from before the start date to after it lowers the balance by its amount', () => {
    const before = mv({ date: '2025-12-31', amountCents: 5000 });
    expect(balanceEffect(before, { ...before, date: '2026-01-01' }, START)).toBe(-5000);
  });

  it('D1: moving an expense from after the start date to before it raises the balance by its amount', () => {
    const before = mv({ date: '2026-01-01', amountCents: 5000 });
    expect(balanceEffect(before, { ...before, date: '2025-12-31' }, START)).toBe(5000);
  });

  it('D1: with the earliest possible start date everything counts', () => {
    const before = mv({ date: '0000-01-01', amountCents: 5000 });
    expect(balanceEffect(before, null, EARLIEST_DATE)).toBe(5000);
  });

  it('R1: an edit that changes nothing has effect 0', () => {
    const before = mv({ date: '2026-11-10', amountCents: 5000 });
    expect(balanceEffect(before, { ...before }, START)).toBe(0);
  });

  it('property: total balance + effect = total balance of the corrected list (R27, D1, D3)', () => {
    const KINDS: readonly MovementKind[] = MOVEMENT_KINDS;
    for (let seed = 1; seed <= 300; seed++) {
      const rand = mulberry32(seed);
      const pick = <T>(xs: readonly T[]): T => xs[Math.floor(rand() * xs.length)];
      const randomDate = (): IsoDate => {
        const m = 1 + Math.floor(rand() * 3);
        const d = 1 + Math.floor(rand() * 28);
        return `2026-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      };
      const randomMovement = (id: number): Movement => {
        const kind = pick(KINDS);
        const pocket = (): number | null => (rand() < 0.5 ? null : 1 + Math.floor(rand() * 3));
        let fromPocketId: number | null = null;
        let toPocketId: number | null = null;
        if (kind === 'expense') fromPocketId = pocket();
        else if (kind === 'transfer') {
          fromPocketId = pocket();
          toPocketId = pocket();
        } else toPocketId = pocket();
        return {
          id,
          date: randomDate(),
          kind,
          amountCents: 1 + Math.floor(rand() * 300000),
          fromPocketId,
          toPocketId,
          category: kind === 'expense' || kind === 'refund' ? pick(CATEGORIES) : null,
          note: null,
          fixedExpenseId: null,
          fixedPaymentId: null,
          budgetId: null,
          cycleId: null,
        };
      };

      const startDate = '2026-02-10';
      const count = 1 + Math.floor(rand() * 12);
      const list = Array.from({ length: count }, (_, i) => randomMovement(i + 1));
      const index = Math.floor(rand() * count);
      const before = list[index];
      const after = rand() < 0.3 ? null : randomMovement(before.id);
      const corrected = list.flatMap((m, i) => (i !== index ? [m] : after ? [after] : []));

      const expected = totalBalance(corrected, startDate);
      const actual = totalBalance(list, startDate) + balanceEffect(before, after, startDate);
      if (actual !== expected) {
        throw new Error(
          `seed ${seed}: total + effect = ${actual}, corrected total = ${expected}; before ${JSON.stringify(before)} after ${JSON.stringify(after)} start ${startDate}`,
        );
      }
    }
  });
});

describe('currentCycle', () => {
  it('R12: before the first salary there is no cycle', () => {
    expect(currentCycle([])).toBeNull();
  });

  it('R12: with one cycle, that one is the current cycle', () => {
    const c = cycle(1, '2026-11-25');
    expect(currentCycle([c])).toBe(c);
  });

  it('R12: the cycle that started last is the current one', () => {
    const nov = cycle(1, '2026-11-25');
    const dec = cycle(2, '2026-12-25');
    expect(currentCycle([nov, dec])).toBe(dec);
  });

  it('R12: the order of the list does not matter', () => {
    const oct = cycle(1, '2026-10-25');
    const nov = cycle(2, '2026-11-25');
    const dec = cycle(3, '2026-12-25');
    expect(currentCycle([dec, oct, nov])).toBe(dec);
    expect(currentCycle([oct, dec, nov])).toBe(dec);
    expect(currentCycle([nov, oct, dec])).toBe(dec);
  });

  it('R12: the latest start date wins over the highest id', () => {
    const early = cycle(9, '2026-10-25');
    const late = cycle(1, '2026-11-25');
    expect(currentCycle([early, late])).toBe(late);
  });
});

describe('isInPreviousCycle', () => {
  const cycles = [cycle(1, '2026-10-25'), cycle(2, '2026-11-25')];

  it('R27: an expense of 10 Nov is before the current cycle that started on 25 Nov', () => {
    expect(isInPreviousCycle('2026-11-10', cycles)).toBe(true);
  });

  it('R27: a date in the older cycle is in a previous cycle', () => {
    expect(isInPreviousCycle('2026-10-30', cycles)).toBe(true);
  });

  it('R27: the day before the current cycle starts is in a previous cycle', () => {
    expect(isInPreviousCycle('2026-11-24', cycles)).toBe(true);
  });

  it('R27: the start date of the current cycle is not in a previous cycle', () => {
    expect(isInPreviousCycle('2026-11-25', cycles)).toBe(false);
  });

  it('R27: a date after the start of the current cycle is not in a previous cycle', () => {
    expect(isInPreviousCycle('2026-12-05', cycles)).toBe(false);
  });

  it('R27: a date before every cycle is in a previous cycle', () => {
    expect(isInPreviousCycle('2025-01-01', cycles)).toBe(true);
  });

  it('R27: without cycles nothing is in a previous cycle', () => {
    expect(isInPreviousCycle('2026-11-10', [])).toBe(false);
  });

  it('R27: the order of the cycles does not matter', () => {
    expect(isInPreviousCycle('2026-11-10', [cycles[1], cycles[0]])).toBe(true);
    expect(isInPreviousCycle('2026-11-25', [cycles[1], cycles[0]])).toBe(false);
  });
});

describe('validateMovement with a start date', () => {
  const START = '2026-12-04';

  it('R18: started on 4 Dec, an expense dated 3 Dec is not saved', () => {
    expect(validateMovement(fields({ date: '2026-12-03' }), TODAY, START).date).toBe(
      'before_start',
    );
  });

  it('R18: the start date itself is fine', () => {
    expect(validateMovement(fields({ date: START }), TODAY, START).date).toBeUndefined();
  });
});
