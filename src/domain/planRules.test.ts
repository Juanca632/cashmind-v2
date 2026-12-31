import {
  lastSalary,
  parsePercent,
  planSplit,
  validateFixedCost,
  type FixedCostFields,
} from './planRules';
import { CATEGORIES, MOVEMENT_KINDS, type Movement, type MovementKind } from './types';

// Base example of docs/business-rules.md: salary 2 000 €, savings 20 %, fixed costs 900 €
// (rent 700 € on day 5 + phone 200 € on day 12).

type MovementInput = Partial<Movement> & Pick<Movement, 'id' | 'kind' | 'amountCents' | 'date'>;

function movement(input: MovementInput): Movement {
  return {
    fromPocketId: null,
    toPocketId: null,
    category: input.kind === 'expense' || input.kind === 'refund' ? 'other' : null,
    note: null,
    fixedExpenseId: null,
    fixedPaymentId: null,
    budgetId: null,
    cycleId: null,
    ...input,
  };
}

function salary(id: number, date: string, amountCents = 200000): Movement {
  return movement({ id, kind: 'salary', amountCents, date });
}

function fixedCost(fields: Partial<FixedCostFields> = {}): FixedCostFields {
  return {
    name: 'Rent',
    amountCents: 70000,
    nextDate: '2027-01-05',
    category: 'housing',
    ...fields,
  };
}

/** mulberry32: a small seeded generator, so that a failure can be reproduced from its seed. */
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

function randomInt(random: () => number, min: number, max: number): number {
  return min + Math.floor(random() * (max - min + 1));
}

function pick<T>(random: () => number, items: readonly T[]): T {
  return items[randomInt(random, 0, items.length - 1)];
}

function shuffled<T>(random: () => number, items: readonly T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = randomInt(random, 0, i);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

describe('validateFixedCost', () => {
  it('R17: rent 700 € on day 5 can be saved', () => {
    expect(validateFixedCost(fixedCost())).toEqual({});
  });

  it('R17: phone 200 € on day 12 can be saved', () => {
    expect(
      validateFixedCost(
        fixedCost({
          name: 'Phone',
          amountCents: 20000,
          nextDate: '2027-01-12',
          category: 'subscriptions',
        }),
      ),
    ).toEqual({});
  });

  it('R17: gym 30 € can be saved', () => {
    expect(
      validateFixedCost(fixedCost({ name: 'Gym', amountCents: 3000, category: 'health' })),
    ).toEqual({});
  });

  it('R17: the smallest amount, 1 cent, can be saved', () => {
    expect(validateFixedCost(fixedCost({ amountCents: 1 }))).toEqual({});
  });

  it.each([
    ['not a valid amount', null],
    ['zero', 0],
    ['negative', -70000],
    ['a fraction of a cent', 70000.5],
    ['less than one cent', 0.5],
    ['NaN', Number.NaN],
    ['infinite', Number.POSITIVE_INFINITY],
  ])('R17: an amount that is %s is invalid', (_label, amountCents) => {
    expect(validateFixedCost(fixedCost({ amountCents }))).toEqual({ amount: 'invalid' });
  });

  it('R17: the next payment date is required', () => {
    expect(validateFixedCost(fixedCost({ nextDate: null }))).toEqual({ nextDate: 'required' });
  });

  it.each(['', ' ', '     '])('R17: the name %j is required', (name) => {
    expect(validateFixedCost(fixedCost({ name }))).toEqual({ name: 'required' });
  });

  it('R17: a name with spaces around it is not empty', () => {
    expect(validateFixedCost(fixedCost({ name: '  Rent  ' }))).toEqual({});
  });

  it('R17: every wrong field has its own entry', () => {
    expect(
      validateFixedCost({ name: '  ', amountCents: null, nextDate: null, category: null }),
    ).toEqual({
      name: 'required',
      amount: 'invalid',
      nextDate: 'required',
      category: 'required',
    });
  });

  // R18 example: the salary arrived on 5 Dec, the start date is 4 Dec, set up on 15 Dec.
  it('R18: a next payment date already past (5 Dec, set up on 15 Dec) is valid', () => {
    expect(validateFixedCost(fixedCost({ nextDate: '2026-12-05' }))).toEqual({});
  });

  it('R18: a next payment date on the start date itself (4 Dec) is valid', () => {
    expect(validateFixedCost(fixedCost({ nextDate: '2026-12-04' }))).toEqual({});
  });

  // There is no start date until F6, so a date before it cannot be rejected here.
  it('R18: any past date is valid, even a very old one', () => {
    expect(validateFixedCost(fixedCost({ nextDate: '2020-02-29' }))).toEqual({});
  });

  it('R18: a future date is valid', () => {
    expect(validateFixedCost(fixedCost({ nextDate: '2028-01-05' }))).toEqual({});
  });

  it.each(CATEGORIES)('R22: a fixed cost can have the category %s', (category) => {
    expect(validateFixedCost(fixedCost({ category }))).toEqual({});
  });

  it('R22: a fixed cost without a category cannot be saved', () => {
    expect(validateFixedCost(fixedCost({ category: null }))).toEqual({ category: 'required' });
  });
});

describe('parsePercent', () => {
  it("R23: the savings % of the base example, '20', is 20", () => {
    expect(parsePercent('20')).toBe(20);
  });

  // 55 % is the maximum of the R23 example and 60 % goes over it: both are well-formed
  // percentages, the limit is checked by checkPlan.
  it.each([
    ['55', 55],
    ['60', 60],
  ])('R23: %j is read as a percentage', (text, expected) => {
    expect(parsePercent(text)).toBe(expected);
  });

  it.each([
    ['0', 0],
    ['1', 1],
    ['99', 99],
    ['100', 100],
  ])('R23: the edge %j is accepted', (text, expected) => {
    expect(parsePercent(text)).toBe(expected);
  });

  it.each([' 20', '20 ', '   20   '])('R23: spaces around it are ignored: %j', (text) => {
    expect(parsePercent(text)).toBe(20);
  });

  // Not in R23. The value is a whole number, so it is accepted.
  it("R23: a leading zero, '05', is 5", () => {
    expect(parsePercent('05')).toBe(5);
  });

  it.each([
    '',
    '   ',
    '101',
    '1000',
    '-1',
    '-0',
    '-20',
    '+20',
    '20.5',
    '20.0',
    '20,5',
    '20.',
    '.5',
    '20%',
    '2 0',
    '1e2',
    '0x14',
    'twenty',
    '20a',
    'NaN',
    'Infinity',
  ])('R23: %j is not a savings %%', (text) => {
    expect(parsePercent(text)).toBeNull();
  });

  it('R23: property: accepts every whole number from 0 to 100, and none above', () => {
    for (let value = 0; value <= 1000; value++) {
      expect({ value, parsed: parsePercent(String(value)) }).toEqual({
        value,
        parsed: value <= 100 ? value : null,
      });
    }
  });

  it('R23: property: accepts exactly digits worth 0–100, with optional spaces around', () => {
    // Digits are repeated so that many of the random texts are valid percentages.
    const alphabet = [...'012345678901234567890123456789', ' ', ' ', ...'-+.,%ex a'];
    for (let seed = 1; seed <= 1000; seed++) {
      const random = mulberry32(seed);
      const length = randomInt(random, 0, 5);
      let text = '';
      for (let i = 0; i < length; i++) text += pick(random, alphabet);

      const digits = text.replace(/^ +| +$/g, '');
      const expected = /^[0-9]+$/.test(digits) && Number(digits) <= 100 ? Number(digits) : null;

      expect({ seed, text, parsed: parsePercent(text) }).toEqual({
        seed,
        text,
        parsed: expected,
      });
    }
  });
});

describe('lastSalary', () => {
  it('R23: the last recorded salary of the base example is 2,000 €', () => {
    expect(lastSalary([salary(1, '2026-11-25')])?.amountCents).toBe(200000);
  });

  it('R23: an empty list has no last salary', () => {
    expect(lastSalary([])).toBeNull();
  });

  it('R23: a list without salaries has no last salary, whatever else it holds', () => {
    const movements = MOVEMENT_KINDS.filter((kind) => kind !== 'salary').map((kind, index) =>
      movement({ id: index + 1, kind, amountCents: 200000, date: '2026-12-05' }),
    );

    expect(lastSalary(movements)).toBeNull();
  });

  it('R23: returns the salary movement itself, with all its fields', () => {
    const only = movement({
      id: 7,
      kind: 'salary',
      amountCents: 200000,
      date: '2026-12-05',
      note: 'December',
      fixedPaymentId: null,
      budgetId: null,
      cycleId: 3,
    });

    expect(lastSalary([only])).toEqual(only);
  });

  it('R23: the latest date wins over the one typed last', () => {
    const december = salary(1, '2026-12-05', 200000);
    const november = salary(2, '2026-11-05', 250000);

    expect(lastSalary([december, november])).toEqual(december);
    expect(lastSalary([november, december])).toEqual(december);
  });

  it('R23: dates are compared across years', () => {
    const january = salary(1, '2027-01-05');
    const december = salary(2, '2026-12-25');

    expect(lastSalary([december, january])).toEqual(january);
  });

  it('R23: on the same date, the highest id wins', () => {
    const first = salary(2, '2026-12-05', 200000);
    const second = salary(10, '2026-12-05', 210000);

    expect(lastSalary([first, second])).toEqual(second);
    expect(lastSalary([second, first])).toEqual(second);
  });

  it('R23: the latest salary counts, not the largest one', () => {
    const movements = [salary(1, '2026-11-05', 250000), salary(2, '2026-12-05', 110000)];

    expect(lastSalary(movements)?.amountCents).toBe(110000);
  });

  it('R23: later movements of other kinds are ignored', () => {
    const paid = salary(1, '2026-12-05');
    const later = MOVEMENT_KINDS.filter((kind) => kind !== 'salary').map((kind, index) =>
      movement({ id: index + 2, kind, amountCents: 500000, date: '2026-12-20' }),
    );

    expect(lastSalary([...later, paid])).toEqual(paid);
  });

  // R18 example: start date 4 Dec, the salary of the 5th is recorded by hand.
  it('R23: with the start date of 4 Dec, the salary of the 5th is the last one', () => {
    const movements = [
      movement({ id: 1, kind: 'opening', amountCents: 15000, date: '2026-12-04' }),
      salary(2, '2026-12-05'),
      movement({ id: 3, kind: 'expense', amountCents: 3000, date: '2026-12-06' }),
    ];

    expect(lastSalary(movements)).toEqual(movements[1]);
  });

  it('R23: a salary dated on the start date itself counts', () => {
    const movements = [
      movement({ id: 1, kind: 'opening', amountCents: 15000, date: '2026-12-04' }),
      salary(2, '2026-12-04'),
    ];

    expect(lastSalary(movements)).toEqual(movements[1]);
  });

  // Imported history (R21, D1) may hold salaries dated before the start date. They are the best
  // reference until a later one is recorded.
  it('R23: a salary dated before the start date counts when there is no later one', () => {
    const imported = salary(2, '2026-11-25');
    const movements = [
      movement({ id: 1, kind: 'opening', amountCents: 15000, date: '2026-12-04' }),
      imported,
    ];

    expect(lastSalary(movements)).toEqual(imported);
  });

  it('R23: does not reorder the list it receives', () => {
    const movements = [salary(1, '2026-11-05'), salary(2, '2026-12-05'), salary(3, '2026-10-05')];
    const before = [...movements];

    lastSalary(movements);

    expect(movements).toEqual(before);
  });

  it('R23: property: order does not matter and other kinds are ignored', () => {
    // Few dates, so that several salaries often share one.
    const dates = ['2026-10-31', '2026-11-25', '2026-12-04', '2026-12-05', '2027-01-05'];
    const otherKinds: MovementKind[] = MOVEMENT_KINDS.filter((kind) => kind !== 'salary');

    for (let seed = 1; seed <= 300; seed++) {
      const random = mulberry32(seed);
      const length = randomInt(random, 0, 12);
      // Ids are unique but unrelated to the position in the list and to the date.
      const ids = shuffled(
        random,
        Array.from({ length }, (_, index) => index + 1),
      );
      const movements = ids.map((id) =>
        movement({
          id,
          kind: random() < 0.4 ? 'salary' : pick(random, otherKinds),
          amountCents: randomInt(random, 1, 300000),
          date: pick(random, dates),
        }),
      );

      const salaries = movements.filter((m) => m.kind === 'salary');
      const expected =
        [...salaries].sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id).at(-1) ?? null;

      expect({ seed, last: lastSalary(movements) }).toEqual({ seed, last: expected });
      expect({ seed, last: lastSalary(shuffled(random, movements)) }).toEqual({
        seed,
        last: expected,
      });
      expect({ seed, last: lastSalary(salaries) }).toEqual({ seed, last: expected });
    }
  });
});

describe('validateFixedCost with a start date', () => {
  const START = '2026-12-04';
  const rent = { name: 'Rent', amountCents: 90000, category: 'housing' } as const;

  it('R18: the next payment can be the start date or later, not before', () => {
    expect(validateFixedCost({ ...rent, nextDate: '2026-12-03' }, START)).toEqual({
      nextDate: 'before_start',
    });
    expect(validateFixedCost({ ...rent, nextDate: START }, START)).toEqual({});
    expect(validateFixedCost({ ...rent, nextDate: '2027-01-06' }, START)).toEqual({});
  });

  it('a missing date is still required', () => {
    expect(validateFixedCost({ ...rent, nextDate: null }, START)).toEqual({ nextDate: 'required' });
  });
});

describe('planSplit', () => {
  it('splits 2,000 € in 900 € of fixed costs, 400 € of savings and the rest', () => {
    expect(planSplit(200000, 90000, 20)).toEqual({
      salaryCents: 200000,
      fixed: { amountCents: 90000, share: 0.45 },
      savings: { amountCents: 40000, share: 0.2 },
      free: { amountCents: 70000, share: 0.35 },
    });
  });

  it('R24: the savings are at most what is left after the fixed costs', () => {
    expect(planSplit(200000, 90000, 60)).toMatchObject({
      savings: { amountCents: 110000, share: 0.55 },
      free: { amountCents: 0, share: 0 },
    });
  });

  it('R24: with fixed costs above the salary, they fill the bar and the rest is negative', () => {
    expect(planSplit(80000, 90000, 20)).toEqual({
      salaryCents: 80000,
      fixed: { amountCents: 90000, share: 1 },
      savings: { amountCents: 0, share: 0 },
      free: { amountCents: -10000, share: 0 },
    });
  });

  it.each([null, 0])('there is nothing to split with a salary of %j', (salaryCents) => {
    expect(planSplit(salaryCents, 90000, 20)).toBeNull();
  });

  it('is always whole cents that add up to the salary, and shares that add up to 1', () => {
    const random = mulberry32(7);
    for (let i = 0; i < 300; i++) {
      const salaryCents = randomInt(random, 1, 300000);
      const split = planSplit(
        salaryCents,
        randomInt(random, 0, 300000),
        randomInt(random, 0, 100),
      )!;
      const parts = [split.fixed, split.savings, split.free];
      expect(parts.every((part) => Number.isSafeInteger(part.amountCents))).toBe(true);
      expect(parts.reduce((sum, part) => sum + part.amountCents, 0)).toBe(salaryCents);
      expect(parts.reduce((sum, part) => sum + part.share, 0)).toBeCloseTo(1);
    }
  });
});
