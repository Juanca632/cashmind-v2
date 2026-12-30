/**
 * @jest-environment node
 */
import { movementRows, rowsByDay, type ListRow } from './movementList';
import type { FixedPayment, IsoDate, Movement, MovementKind } from './types';

const FIXED_POCKET = 1;

/** A movement: by default between the free balance and the outside, with no links. */
function movement(
  id: number,
  date: IsoDate,
  kind: MovementKind,
  amountCents: number,
  over: Partial<Movement> = {},
): Movement {
  return {
    id,
    date,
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
    ...over,
  };
}

/** Money set aside by a cycle (R4). */
function setAside(id: number, date: IsoDate, amountCents: number, cycleId: number): Movement {
  return movement(id, date, 'transfer', amountCents, {
    toPocketId: FIXED_POCKET,
    fixedExpenseId: id,
    cycleId,
  });
}

function payment(
  id: number,
  date: IsoDate,
  amountCents: number,
  over: Partial<FixedPayment> = {},
): FixedPayment {
  return {
    id,
    fixedExpenseId: id,
    dueDate: date,
    date,
    plannedCents: amountCents,
    amountCents,
    category: 'housing',
    note: null,
    ...over,
  };
}

/** A part of a payment: an expense from the pocket or from free, or what is released. */
function part(
  id: number,
  of: FixedPayment,
  amountCents: number,
  over: Partial<Movement> = {},
): Movement {
  return movement(id, of.date, 'expense', amountCents, {
    fromPocketId: FIXED_POCKET,
    category: of.category,
    fixedExpenseId: of.fixedExpenseId,
    fixedPaymentId: of.id,
    ...over,
  });
}

const movementRow = (m: Movement): ListRow => ({ type: 'movement', movement: m });
const paymentRow = (p: FixedPayment): ListRow => ({ type: 'payment', payment: p });
const setAsideRow = (cycleId: number, date: IsoDate, amountCents: number): ListRow => ({
  type: 'setAside',
  cycleId,
  date,
  amountCents,
});

describe('movementRows', () => {
  it('R4: the 900 € set aside by a salary are one row', () => {
    const salary = movement(1, '2026-12-05', 'salary', 200000);
    const rows = movementRows(
      [salary, setAside(2, '2026-12-05', 70000, 1), setAside(3, '2026-12-05', 20000, 1)],
      [],
    );
    expect(rows).toEqual([movementRow(salary), setAsideRow(1, '2026-12-05', 90000)]);
  });

  it('R5: rent paid from the pocket is one row, the payment', () => {
    const rent = payment(1, '2026-12-05', 70000);
    expect(movementRows([part(1, rent, 70000)], [rent])).toEqual([paymentRow(rent)]);
  });

  it('D3: a bill split between pocket and free is one row with its full amount', () => {
    const bill = payment(1, '2026-12-10', 7200, { plannedCents: 6000 });
    const rows = movementRows(
      [part(1, bill, 6000), part(2, bill, 1200, { fromPocketId: null })],
      [bill],
    );
    expect(rows).toEqual([paymentRow(bill)]);
  });

  it('R17: a smaller bill and what goes back to free are one row', () => {
    const bill = payment(1, '2026-12-10', 5000, { plannedCents: 6000 });
    const rows = movementRows(
      [part(1, bill, 5000), part(2, bill, 1000, { kind: 'transfer', category: null })],
      [bill],
    );
    expect(rows).toEqual([paymentRow(bill)]);
  });

  it('R17: a deleted payment is left out, together with the money it gave back', () => {
    const deleted = payment(1, '2026-12-05', 0, { plannedCents: 70000 });
    const back = part(1, deleted, 70000, { kind: 'transfer', category: null });
    expect(movementRows([back], [deleted])).toEqual([]);
  });

  it('R17: a deleted payment with no movements is left out too', () => {
    expect(movementRows([], [payment(1, '2026-12-05', 0, { plannedCents: 70000 })])).toEqual([]);
  });

  it('R17: an empty list has no rows', () => {
    expect(movementRows([], [])).toEqual([]);
  });

  it('D3: most recent date first, across months and years', () => {
    const rent = payment(1, '2026-12-05', 70000);
    const old = movement(3, '2026-11-20', 'expense', 1000);
    const newYear = movement(1, '2027-01-02', 'expense', 3000);
    const rows = movementRows([old, part(4, rent, 70000), newYear], [rent]);
    expect(rows).toEqual([movementRow(newYear), paymentRow(rent), movementRow(old)]);
  });

  it('R4: on the same date: payments, then movements by id, then money set aside', () => {
    const date = '2026-12-05';
    const rent = payment(1, date, 70000);
    const salary = movement(2, date, 'salary', 200000);
    const dinner = movement(9, date, 'expense', 3000);
    const rows = movementRows(
      [salary, setAside(3, date, 90000, 1), part(10, rent, 70000), dinner],
      [rent],
    );
    expect(rows).toEqual([
      paymentRow(rent),
      movementRow(dinner),
      movementRow(salary),
      setAsideRow(1, date, 90000),
    ]);
  });

  // AMBIGUOUS: "Payments go by id, and money set aside by cycle, highest first." Read as
  // "highest first" for both payments and money set aside.
  it('R17: payments of the same date go by id, highest first', () => {
    const rent = payment(1, '2026-12-05', 70000);
    const phone = payment(2, '2026-12-05', 20000);
    const rows = movementRows([part(1, phone, 20000), part(2, rent, 70000)], [rent, phone]);
    expect(rows).toEqual([paymentRow(phone), paymentRow(rent)]);
  });

  it('R4: money set aside on the same date goes by cycle, highest first', () => {
    const date = '2026-12-05';
    const rows = movementRows([setAside(1, date, 90000, 1), setAside(2, date, 93000, 2)], []);
    expect(rows).toEqual([setAsideRow(2, date, 93000), setAsideRow(1, date, 90000)]);
  });

  it('R18: the row of a payment is on the date of the payment, not on its due date', () => {
    const rent = payment(1, '2026-12-05', 70000, { date: '2026-12-09' });
    const before = movement(1, '2026-12-07', 'expense', 1000);
    const rows = movementRows([before, part(2, rent, 70000)], [rent]);
    expect(rows).toEqual([paymentRow(rent), movementRow(before)]);
  });

  // AMBIGUOUS: a fixed cost added during a cycle is set aside at once (R17). If that transfer
  // carries the cycle's id on a later date, the contract does not say which date the single row
  // has. Only the number of rows and the total are checked.
  it('R17: gym 30 € added to the cycle of 900 €: one row of 930 €', () => {
    const rows = movementRows(
      [setAside(1, '2026-12-05', 90000, 1), setAside(2, '2026-12-08', 3000, 1)],
      [],
    );
    expect(rows).toEqual([
      { type: 'setAside', cycleId: 1, date: expect.any(String), amountCents: 93000 },
    ]);
  });

  it('D3: other movements keep their own row, whatever their kind', () => {
    const list = [
      movement(6, '2026-12-04', 'opening', 50000),
      movement(5, '2026-12-04', 'transfer', 25000, { toPocketId: 2 }),
      movement(4, '2026-12-04', 'refund', 3000),
      movement(3, '2026-12-04', 'other_income', 5000),
      movement(2, '2026-12-04', 'expense', 6000, { fromPocketId: 2 }),
      movement(1, '2026-11-04', 'expense', 1000), // imported history, before the start date
    ];
    expect(movementRows([...list].reverse(), [])).toEqual(list.map(movementRow));
  });

  it('R17: the inputs are not mutated', () => {
    const rent = payment(1, '2026-12-05', 70000);
    const deleted = payment(2, '2026-12-06', 0, { plannedCents: 20000 });
    const movements = [
      movement(1, '2026-12-01', 'expense', 1000),
      setAside(2, '2026-12-05', 70000, 1),
      setAside(3, '2026-12-05', 20000, 1),
      part(4, rent, 70000),
      movement(5, '2026-12-10', 'expense', 2000),
    ];
    const payments = [rent, deleted];
    const copy = structuredClone({ movements, payments });

    movementRows(movements, payments);

    expect({ movements, payments }).toEqual(copy);
  });
});

/** mulberry32: a small seeded generator, so a failing list can be reproduced. */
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

describe('the payment of a budget', () => {
  const BUDGET = 9;
  const date = '2026-12-05';
  const part16 = (id: number, amountCents: number, over: Partial<Movement> = {}) =>
    movement(id, date, 'expense', amountCents, { budgetId: BUDGET, category: 'leisure', ...over });

  it('R16: 70 € for a budget of 60 € are one row of 70 €', () => {
    expect(movementRows([part16(2, 6000, { fromPocketId: BUDGET }), part16(3, 1000)], [])).toEqual([
      {
        type: 'budgetPayment',
        payment: {
          id: 2,
          budgetId: BUDGET,
          date,
          amountCents: 7000,
          category: 'leisure',
          note: null,
        },
      },
    ]);
  });

  it('R16: 55 € for a budget of 60 € are one row, without the 5 € that go back', () => {
    const back = part16(3, 500, { kind: 'transfer', category: null, fromPocketId: BUDGET });
    const rows = movementRows([part16(2, 5500, { fromPocketId: BUDGET }), back], []);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ type: 'budgetPayment', payment: { amountCents: 5500 } });
  });

  it('goes with the movements of its day, by id', () => {
    const [older, newer] = [movement(1, date, 'expense', 100), movement(5, date, 'expense', 200)];
    const setAsideForIt = movement(4, date, 'transfer', 6000, { toPocketId: BUDGET });
    const rows = movementRows([older, part16(2, 6000), setAsideForIt, newer], []);
    expect(rows.map((row) => (row.type === 'movement' ? row.movement.id : row.type))).toEqual([
      5,
      4,
      'budgetPayment',
      1,
    ]);
  });
});

describe('movementRows on random lists', () => {
  it('D3: one row per thing the user did, in a fixed order, whatever the order of the input', () => {
    for (let seed = 1; seed <= 300; seed++) {
      try {
        const random = rng(seed);
        const date = () => `2026-12-0${1 + random(4)}`;
        let id = 0;

        const loose = Array.from({ length: random(6) }, () =>
          movement(++id, date(), 'expense', 100 + random(5000)),
        );
        const payments = Array.from({ length: random(5) }, (_, i) =>
          payment(i + 1, date(), random(3) === 0 ? 0 : 1000 + random(5000), {
            plannedCents: 6000,
          }),
        );
        const parts = payments.flatMap((p) =>
          p.amountCents === 0
            ? [part(++id, p, 6000, { kind: 'transfer', category: null })]
            : [part(++id, p, p.amountCents)],
        );
        const cycles = Array.from({ length: random(3) }, (_, i) => {
          const day = date();
          const amounts = Array.from({ length: 1 + random(3) }, () => 100 + random(5000));
          return {
            row: setAsideRow(
              i + 1,
              day,
              amounts.reduce((a, b) => a + b, 0),
            ),
            movements: amounts.map((amount) => setAside(++id, day, amount, i + 1)),
          };
        });

        // Sort key: date, then payments over movements over money set aside, then id.
        const pad = (n: number) => String(n).padStart(3, '0');
        const expected = [
          ...payments
            .filter((p) => p.amountCents > 0)
            .map((p) => ({ key: `${p.date} 2 ${pad(p.id)}`, row: paymentRow(p) })),
          ...loose.map((m) => ({ key: `${m.date} 1 ${pad(m.id)}`, row: movementRow(m) })),
          ...cycles.map((c, i) => ({
            key: `${c.movements[0].date} 0 ${pad(i + 1)}`,
            row: c.row,
          })),
        ]
          .sort((a, b) => (a.key < b.key ? 1 : -1))
          .map((entry) => entry.row);

        const movements = [...loose, ...parts, ...cycles.flatMap((c) => c.movements)];
        expect(movementRows(shuffle(random, movements), shuffle(random, payments))).toEqual(
          expected,
        );
      } catch (error) {
        throw new Error(`seed ${seed}: ${(error as Error).message}`);
      }
    }
  });
});

describe('rowsByDay', () => {
  it('groups the rows of each day and keeps their order', () => {
    const rows = movementRows(
      [
        movement(1, '2026-12-04', 'salary', 200000),
        setAside(2, '2026-12-04', 70000, 1),
        movement(3, '2026-12-05', 'expense', 1000),
        movement(4, '2026-12-05', 'expense', 2000),
      ],
      [payment(9, '2026-12-05', 70000)],
    );
    const days = rowsByDay(rows);
    expect(days.map(({ date, rows }) => [date, rows.length])).toEqual([
      ['2026-12-05', 3],
      ['2026-12-04', 2],
    ]);
    expect(days.flatMap((day) => day.rows)).toEqual(rows);
  });

  it('has no days without rows', () => {
    expect(rowsByDay([])).toEqual([]);
  });
});
