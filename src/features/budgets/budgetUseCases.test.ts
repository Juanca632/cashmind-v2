/**
 * @jest-environment node
 */
import type { Db } from '@/data/db';
import { listCycles } from '@/data/cycles';
import { getMovement, listMovements } from '@/data/movements';
import { listPockets } from '@/data/pockets';
import { spendingByCategory } from '@/domain/categories';
import type { IsoDate } from '@/domain/types';

import { balances, createStartedDb, setToday, snapshot as storedMoney } from '../cycle/testing';
import { loadHome } from '../home/homeUseCases';
import {
  editMovement,
  loadMovements,
  recordMovement,
  removeMovement,
} from '../movements/movementUseCases';
import { addFixedCost, saveSavingsPercent } from '../plan/planUseCases';
import { closeSavingsPocket, createPocket, loadPocket } from '../savings/savingsUseCases';
import { today } from '../shared/today';
import {
  cancelBudget,
  changeBudget,
  createBudget,
  editBudgetPayment,
  loadBudget,
  loadBudgetPayment,
  loadBudgets,
  payBudget,
  previewBudgetPayment,
  removeBudgetPayment,
} from './budgetUseCases';

const TODAY = '2026-12-10';

let db: Db;
/** The base example of the rules: can spend 700 €, 1,100 € free. */
beforeEach(async () => {
  setToday(TODAY);
  db = await createStartedDb('2026-11-01');
  await saveSavingsPercent(db, 20);
  await addFixedCost(db, {
    name: 'Rent',
    amountCents: 90000,
    frequency: 'monthly',
    nextDate: '2026-12-28',
    category: 'housing',
  });
  await salary('2026-12-01');
});
afterEach(() => jest.useRealTimers());

const salary = (date: IsoDate) =>
  recordMovement(db, { kind: 'salary', amountCents: 200000, date, category: null, note: null });
const canSpend = async () => (await loadHome(db)).canSpendCents;
const snapshot = async () => [await storedMoney(db), await listPockets(db)];
const pay = (amountCents: number, date = TODAY) =>
  ({ amountCents, date, category: 'leisure', note: null }) as const;

async function budget(amountCents = 6000, name = 'Birthday gift'): Promise<number> {
  expect(await createBudget(db, { name, amountCents, dueDate: null })).toBeNull();
  return (await listPockets(db)).at(-1)!.id;
}

/** What the lists show, without the salary and what it set aside. */
const rows = async () =>
  (await loadMovements(db)).rows.filter(
    (row) => row.type === 'budgetPayment' || (row.type === 'movement' && row.movement.id > 2),
  );

describe('setting money aside', () => {
  it('R16, FR-002: 60 € lower can spend to 640 €, not the balance or what is still to save', async () => {
    await budget();

    const home = await loadHome(db);
    expect(home).toMatchObject({ balanceCents: 200000, canSpendCents: 64000 });
    expect(home.savings!.pendingCents).toBe(40000);
    expect((await balances(db)).free).toBe(104000);
  });

  it('US1: lists each open budget and their total, apart from savings', async () => {
    await createPocket(db, 'Livret A');
    await budget(6000);
    await budget(10000, 'Car repair');

    const { open, totalCents } = await loadBudgets(db);
    expect(open.map((b) => [b.pocket.name, b.balanceCents])).toEqual([
      ['Birthday gift', 6000],
      ['Car repair', 10000],
    ]);
    expect(totalCents).toBe(16000);
  });

  it('trims the name, and accepts the same one twice', async () => {
    await budget(6000, '  Gift ');
    await budget(6000, 'Gift');
    expect((await loadBudgets(db)).open.map((b) => b.pocket.name)).toEqual(['Gift', 'Gift']);
  });

  it('FR-005: 1,200 € with 1,100 € free is not saved, and says how much is free', async () => {
    const before = await snapshot();
    expect(await createBudget(db, { name: 'Trip', amountCents: 120000, dueDate: null })).toEqual({
      amount: 'too_high',
      maxCents: 110000,
    });
    expect(await createBudget(db, { name: ' ', amountCents: null, dueDate: null })).toMatchObject({
      name: 'required',
      amount: 'invalid',
    });
    expect(await snapshot()).toEqual(before);
  });

  it('accepts more than what I can spend: 900 € → −200 €', async () => {
    await budget(90000);
    expect(await canSpend()).toBe(-20000);
  });

  it('FR-003: a new salary does not touch it', async () => {
    setToday('2027-01-02');
    const id = await budget();
    await salary('2027-01-01');
    expect((await loadBudget(db, id))!.amountCents).toBe(6000);
  });

  it('works before the first salary, with the money that is free', async () => {
    db = await createStartedDb();
    expect(await createBudget(db, { name: 'Gift', amountCents: 100, dueDate: null })).toMatchObject(
      {
        amount: 'too_high',
        maxCents: 0,
      },
    );
    await recordMovement(db, {
      kind: 'other_income',
      amountCents: 5000,
      date: TODAY,
      category: null,
      note: null,
    });
    await budget(5000);
    expect((await balances(db)).free).toBe(0);
  });

  it('D2: deleting the salary keeps the money of the budget', async () => {
    const id = await budget();
    const { salaryMovementId } = (await listCycles(db))[0];
    await removeMovement(db, salaryMovementId);
    expect((await loadBudget(db, id))!.amountCents).toBe(6000);
    expect(await balances(db)).toMatchObject({ total: 0, free: -6000 });
  });

  it('saves nothing when the date of the phone is before the start date', async () => {
    const before = await snapshot();
    setToday('2026-10-01');
    await expect(
      createBudget(db, { name: 'Gift', amountCents: 100, dueDate: null }),
    ).rejects.toThrow(/date/);
    expect(await snapshot()).toEqual(before);
  });
});

describe('paying', () => {
  it.each([
    ['60 €: nothing changes', 6000, 64000],
    ['55 €: 5 € go back', 5500, 64500],
    ['70 €: 10 € come out of the free balance', 7000, 63000],
  ])('R16: %s', async (_, amountCents, expected) => {
    const id = await budget();
    await payBudget(db, id, pay(amountCents));

    expect(await canSpend()).toBe(expected);
    expect((await balances(db)).total).toBe(200000 - amountCents);
    expect(await loadBudget(db, id)).toBeNull();
    expect((await loadBudgets(db)).open).toEqual([]);
  });

  it('FR-009, FR-010: one expense of 70 € in the list and in its category, 10 € in the pace', async () => {
    const id = await budget();
    await payBudget(db, id, { ...pay(7000), note: '  A book ' });

    expect(await rows()).toMatchObject([
      { type: 'budgetPayment', payment: { budgetId: id, amountCents: 7000, note: 'A book' } },
      { type: 'movement', movement: { kind: 'transfer', amountCents: 6000 } },
    ]);
    const all = { start: '2026-12-01', nextStart: null };
    expect(spendingByCategory(await listMovements(db), all).leisure).toBe(7000);
    expect((await loadHome(db)).pace!.pace.spentCents).toBe(1000);
  });

  it('accepts a payment dated before I created the budget, but not a future one', async () => {
    const id = await budget();
    const before = await snapshot();
    await expect(payBudget(db, id, pay(6000, '2026-12-11'))).rejects.toThrow(/date/);
    await expect(payBudget(db, id, pay(6000, '2026-10-31'))).rejects.toThrow(/date/);
    await expect(payBudget(db, id, pay(0))).rejects.toThrow(/amount/);
    expect(await snapshot()).toEqual(before);

    await payBudget(db, id, pay(6000, '2026-12-09'));
    expect((await balances(db)).free).toBe(104000);
  });

  it('FR-008: a failure in the middle saves nothing', async () => {
    const id = await budget();
    const before = await snapshot();
    const { runAsync } = db;
    for (const statement of [/UPDATE pockets/, /INSERT INTO movements/]) {
      let writes = 0;
      db.runAsync = (sql, ...params) => {
        // The movements come first, and the second one fails.
        if (statement.test(sql) && (/pockets/.test(sql) || ++writes === 2)) throw new Error('disk');
        return runAsync.call(db, sql, ...params);
      };
      await expect(payBudget(db, id, pay(7000))).rejects.toThrow('disk');
      db.runAsync = runAsync;
      expect(await snapshot()).toEqual(before);
    }
  });

  it('a refund of what I paid goes to the free balance, and the budget stays closed', async () => {
    const id = await budget();
    await payBudget(db, id, pay(6000));
    await recordMovement(db, { kind: 'refund', ...pay(6000) });
    expect(await canSpend()).toBe(70000);
    expect(await loadBudget(db, id)).toBeNull();
  });

  it('is never paid twice, nor paid after cancelling it', async () => {
    const [paid, cancelled] = [await budget(), await budget()];
    await payBudget(db, paid, pay(6000));
    await cancelBudget(db, cancelled);
    const before = await snapshot();
    for (const id of [paid, cancelled]) {
      await expect(payBudget(db, id, pay(6000))).rejects.toThrow(/not open/);
      await expect(cancelBudget(db, id)).rejects.toThrow(/not open/);
      await expect(
        changeBudget(db, id, { name: 'X', amountCents: 1, dueDate: null }),
      ).rejects.toThrow(/not open/);
    }
    expect(await snapshot()).toEqual(before);
  });
});

describe('changing my plans', () => {
  it.each([
    [8000, 62000],
    [5000, 65000],
  ])('R16: from 60 € to %i cents, can spend is %i', async (amountCents, expected) => {
    const id = await budget();
    expect(await changeBudget(db, id, { name: 'Gift', amountCents, dueDate: null })).toBeNull();
    expect(await canSpend()).toBe(expected);
    expect(await loadBudget(db, id)).toMatchObject({ amountCents, budget: { name: 'Gift' } });
    // One row, with the new amount.
    expect(await rows()).toMatchObject([{ movement: { amountCents } }]);
  });

  it('FR-004: a new name changes no amount', async () => {
    const id = await budget();
    const before = await storedMoney(db);
    expect(
      await changeBudget(db, id, { name: ' Concert ', amountCents: 6000, dueDate: null }),
    ).toBeNull();
    expect((await loadBudget(db, id))!.budget.name).toBe('Concert');
    expect(await storedMoney(db)).toEqual(before);
  });

  it('FR-005: raising it takes up to the free balance, counting what it already holds', async () => {
    const id = await budget();
    const raise = (amountCents: number) =>
      changeBudget(db, id, { name: 'Gift', amountCents, dueDate: null });
    expect(await raise(110001)).toEqual({ amount: 'too_high', maxCents: 110000 });
    expect((await loadBudget(db, id))!.budget.name).toBe('Birthday gift');
    expect(await raise(110000)).toBeNull();
    expect((await balances(db)).free).toBe(0);
  });

  it('with the free balance below 0, I can still rename it or lower it, not raise it', async () => {
    const id = await budget();
    await recordMovement(db, { kind: 'expense', ...pay(150000) });
    expect(await changeBudget(db, id, { name: 'A', amountCents: 6000, dueDate: null })).toBeNull();
    expect(
      await changeBudget(db, id, { name: 'A', amountCents: 6001, dueDate: null }),
    ).toMatchObject({
      maxCents: 6000,
    });
    expect(await changeBudget(db, id, { name: 'A', amountCents: 5000, dueDate: null })).toBeNull();
  });

  it('FR-006: cancelling sends everything back, dated today', async () => {
    const id = await budget();
    setToday('2026-12-12');
    await cancelBudget(db, id);

    expect(await canSpend()).toBe(70000);
    expect((await loadBudgets(db)).open).toEqual([]);
    expect(await rows()).toMatchObject([
      { movement: { kind: 'transfer', fromPocketId: id, amountCents: 6000, date: '2026-12-12' } },
      { movement: { kind: 'transfer', toPocketId: id, amountCents: 6000, date: TODAY } },
    ]);
  });
});

describe('correcting a payment', () => {
  /** Everything but the ids, which change when a payment is written again. */
  const stored = async (from: Db) => (await listMovements(from)).map((m) => ({ ...m, id: 0 }));

  it.each([
    [7000, 5500],
    [5500, 7000],
    [6000, 100],
    [100, 6000],
  ])('FR-011: %i → %i cents is the same as recording it so from the start', async (one, other) => {
    const id = await budget();
    await payBudget(db, id, pay(other, '2026-12-09'));
    const expected = await stored(db);

    await editBudgetPayment(db, id, { ...pay(one), category: 'other', note: 'x' });
    expect(await stored(db)).not.toEqual(expected);
    await editBudgetPayment(db, id, pay(other, '2026-12-09'));

    expect(await stored(db)).toEqual(expected);
    expect(await loadBudget(db, id)).toBeNull();
    await balances(db);
  });

  it('R16: 70 € corrected to 55 € → can spend 645 €', async () => {
    const id = await budget();
    await payBudget(db, id, pay(7000));
    expect(await previewBudgetPayment(db, id, pay(5500))).toEqual({
      previousCycle: false,
      effectCents: 1500,
      freeEffectCents: 1500,
      deletesCycle: false,
    });
    await editBudgetPayment(db, id, pay(5500));
    expect(await canSpend()).toBe(64500);
  });

  it('a correction that is not valid keeps the payment as it was', async () => {
    const id = await budget();
    await payBudget(db, id, pay(7000));
    const before = await snapshot();
    await expect(editBudgetPayment(db, id, pay(5500, '2026-12-11'))).rejects.toThrow(/date/);
    expect(await snapshot()).toEqual(before);
  });

  it('FR-012: deleting it opens the budget with its 60 €, and I can pay it again', async () => {
    const id = await budget();
    await payBudget(db, id, pay(7000));
    expect(await previewBudgetPayment(db, id, null)).toMatchObject({
      effectCents: 7000,
      freeEffectCents: 1000,
    });
    await removeBudgetPayment(db, id);

    expect((await loadBudget(db, id))!.amountCents).toBe(6000);
    expect(await canSpend()).toBe(64000);
    expect(await loadBudgetPayment(db, id)).toBeNull();
    await expect(removeBudgetPayment(db, id)).rejects.toThrow(/no longer exists/);

    await payBudget(db, id, pay(5500));
    expect(await canSpend()).toBe(64500);
  });

  it('deleting it can leave the free balance below 0', async () => {
    const id = await budget();
    await payBudget(db, id, pay(5500));
    await recordMovement(db, { kind: 'expense', ...pay(104500) });
    await removeBudgetPayment(db, id);
    expect((await loadBudget(db, id))!.amountCents).toBe(6000);
    expect((await balances(db)).free).toBe(-500);
  });

  it('R27: tells when the old or the new date is in a previous cycle', async () => {
    const id = await budget();
    await payBudget(db, id, pay(6000));
    setToday('2027-01-02');
    await salary('2027-01-01');
    for (const changes of [pay(5500), pay(6000, '2027-01-02'), null]) {
      expect((await previewBudgetPayment(db, id, changes)).previousCycle).toBe(true);
    }
    await editBudgetPayment(db, id, pay(6000, '2027-01-02'));
    expect((await previewBudgetPayment(db, id, pay(5500, '2027-01-01'))).previousCycle).toBe(false);
    expect((await previewBudgetPayment(db, id, pay(5500))).previousCycle).toBe(true);
  });
});

it('FR-015: nothing of a budget can be changed as a loose movement or a savings pocket', async () => {
  const [paid, cancelled] = [await budget(), await budget()];
  await payBudget(db, paid, pay(7000));
  await cancelBudget(db, cancelled);
  const open = await budget();
  const before = await snapshot();

  // Two transfers in, three parts less one that is 0, one transfer back, and the open one.
  const ofBudgets = (await listMovements(db)).filter(
    ({ cycleId, kind }) => cycleId === null && kind !== 'salary',
  );
  expect(ofBudgets).toHaveLength(6);
  for (const { id } of ofBudgets) {
    const movement = (await getMovement(db, id))!;
    await expect(removeMovement(db, id)).rejects.toThrow(/budget/);
    await expect(editMovement(db, id, { ...movement, amountCents: 1 })).rejects.toThrow(/budget/);
  }
  expect(await loadPocket(db, open)).toBeNull();
  await expect(closeSavingsPocket(db, open)).rejects.toThrow();
  const from = { kind: 'expense', ...pay(100), fromPocketId: open } as const;
  await expect(recordMovement(db, from)).rejects.toThrow(/cannot be paid/);
  expect(await snapshot()).toEqual(before);
});

describe('any sequence', () => {
  function rng(seed: number) {
    let state = seed;
    return (below: number) => {
      state = (Math.imul(state, 1103515245) + 12345) & 0x7fffffff;
      return (state >>> 8) % below;
    };
  }

  it('SC-001, SC-004: keeps R9, no pocket below 0 and nothing in a closed budget', async () => {
    const done = new Set<string>();
    for (let seed = 1; seed <= 25; seed++) {
      const random = rng(seed);
      db = await createStartedDb('2026-11-01');
      for (let step = 0; step < 30; step++) {
        const day = step + 1;
        setToday(`2026-12-${String(day).padStart(2, '0')}`);
        const date = `2026-12-${String(1 + random(day)).padStart(2, '0')}`;
        const budgets = (await listPockets(db)).filter((p) => p.type === 'budget');
        const chosen = budgets[random(budgets.length || 1)];
        const open = chosen && (await loadBudget(db, chosen.id));
        const payment = chosen && (await loadBudgetPayment(db, chosen.id));
        const amountCents = 1 + random(9000);
        const fields = { name: 'B', amountCents, dueDate: random(2) ? today() : null };

        const action = random(6);
        if (step === 0 || action === 0) await salary(date);
        else if (action === 1 || !chosen) await createBudget(db, fields);
        else if (open && action === 2) await changeBudget(db, chosen.id, fields);
        else if (open && action === 3) await cancelBudget(db, chosen.id);
        else if (open) await payBudget(db, chosen.id, pay(amountCents, date));
        else if (payment && action === 2) await removeBudgetPayment(db, chosen.id);
        else if (payment) await editBudgetPayment(db, chosen.id, pay(amountCents, date));
        done.add(`${action}${open ? 'open' : payment ? 'paid' : ''}`);

        // It checks R9 and that no pocket is negative.
        await balances(db);
        const movements = await listMovements(db);
        for (const { id, closedAt } of (await listPockets(db)).filter((p) => p.type === 'budget')) {
          if (closedAt === null) continue;
          const held = movements.reduce(
            (sum, m) =>
              sum +
              (m.toPocketId === id ? m.amountCents : 0) -
              (m.fromPocketId === id ? m.amountCents : 0),
            0,
          );
          if (held !== 0)
            throw new Error(`seed ${seed}, step ${step}: a closed budget holds ${held}`);
        }
      }
    }
    for (const kind of ['2open', '3open', '4open', '2paid', '4paid']) expect(done).toContain(kind);
  });
});

describe('the date of a budget', () => {
  const gift = (dueDate: IsoDate | null, name = 'Gift') => ({ name, amountCents: 6000, dueDate });
  const dateOf = async (id: number) => (await loadBudget(db, id))!.budget.dueDate;

  it('FR-009, SC-004: is added, changed and removed without moving any money', async () => {
    const id = await budget();
    const movements = await listMovements(db);
    expect(await dateOf(id)).toBeNull();

    for (const dueDate of ['2026-12-20', TODAY, null]) {
      expect(await changeBudget(db, id, gift(dueDate))).toBeNull();
      expect(await dateOf(id)).toBe(dueDate);
    }
    expect(await listMovements(db)).toEqual(movements);
    expect(await canSpend()).toBe(64000);
  });

  it('FR-010: a past date saves nothing, unless the budget already had it', async () => {
    const before = await snapshot();
    expect(await createBudget(db, gift('2026-12-09'))).toMatchObject({ dueDate: 'past' });
    expect(await snapshot()).toEqual(before);

    expect(await createBudget(db, gift('2026-12-11'))).toBeNull();
    const { id } = (await listPockets(db)).at(-1)!;
    setToday('2026-12-15');
    expect(await changeBudget(db, id, gift('2026-12-12'))).toMatchObject({ dueDate: 'past' });
    expect(await changeBudget(db, id, gift('2026-12-11', 'Book'))).toBeNull();
    expect((await loadBudget(db, id))!.budget).toMatchObject({
      name: 'Book',
      dueDate: '2026-12-11',
    });
  });

  it('FR-007: an overdue budget also leaves the list when I pay it, cancel it or move its date', async () => {
    const names = async () => (await loadHome(db)).upcoming.map((p) => [p.name, p.status]);
    const ids: number[] = [];
    for (const name of ['A', 'B', 'C']) {
      await createBudget(db, gift('2026-12-11', name));
      ids.push((await listPockets(db)).at(-1)!.id);
    }
    setToday('2026-12-13');
    expect(await names()).toEqual(['A', 'B', 'C'].map((name) => [name, 'overdue']));
    await payBudget(db, ids[0], pay(6000));
    await cancelBudget(db, ids[1]);
    expect(await changeBudget(db, ids[2], gift('2026-12-20', 'C'))).toBeNull();
    expect(await names()).toEqual([['C', 'upcoming']]);
  });

  it('R29: leaves the upcoming payments when it is paid or cancelled, and comes back', async () => {
    const upcoming = async () => (await loadHome(db)).upcoming.map(({ name }) => name);
    await createBudget(db, gift('2026-12-12'));
    const { id } = (await listPockets(db)).at(-1)!;
    expect(await upcoming()).toEqual(['Gift']);
    await payBudget(db, id, pay(6000));
    expect(await upcoming()).toEqual([]);
    await removeBudgetPayment(db, id);
    expect(await upcoming()).toEqual(['Gift']);
    await cancelBudget(db, id);
    expect(await upcoming()).toEqual([]);
  });
});
