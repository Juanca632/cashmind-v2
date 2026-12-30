/**
 * @jest-environment node
 */
import type { Db } from '@/data/db';
import { insertFixedExpense, updateFixedExpense } from '@/data/fixedExpenses';
import { listMovements } from '@/data/movements';
import { listPlanVersions } from '@/data/planVersions';
import { insertPocket, listPockets } from '@/data/pockets';
import { getSettings, updateSettings } from '@/data/settings';
import { createMigratedDb } from '@/data/testing/nodeDb';

import { editPayment, payDueFixedCosts } from '../cycle/cycleUseCases';
import { balances, setToday, snapshot } from '../cycle/testing';
import { loadHome } from '../home/homeUseCases';
import { editMovement, recordMovement, removeMovement } from '../movements/movementUseCases';
import { addFixedCost, editFixedCost, previewDue, saveSavingsPercent } from '../plan/planUseCases';
import { closeSavingsPocket, createPocket, recordMove } from '../savings/savingsUseCases';
import {
  loadOpenings,
  loadSetup,
  previewOpenings,
  saveOpenings,
  saveStart,
  startFromZero,
} from './startUseCases';

const START = '2026-12-04';
const NONE = { accountCents: 0, pockets: [] };

let db: Db;
beforeEach(async () => {
  setToday('2026-12-15');
  db = await createMigratedDb();
});
afterEach(() => jest.useRealTimers());

const fresh = (name: string, amountCents: number | null) => ({ pocketId: null, name, amountCents });
const savingsPockets = async () => (await listPockets(db)).filter((p) => p.type === 'savings');
const everything = async () => ({
  ...(await snapshot(db)),
  pockets: await listPockets(db),
  plans: await listPlanVersions(db),
  settings: await getSettings(db),
});
const rent = {
  name: 'Rent',
  amountCents: 90000,
  frequency: 'monthly',
  nextDate: '2026-12-06',
  category: 'housing',
} as const;
const movement = (kind: 'salary' | 'expense', amountCents: number, date: string) => ({
  kind,
  amountCents,
  date,
  category: kind === 'expense' ? ('eating_out' as const) : null,
  note: null,
});

/** The example of the spec: 500 € in the account, 600 € in Livret A. */
async function start(): Promise<number> {
  await saveStart(db, START, { accountCents: 50000, pockets: [fresh('Livret A', 60000)] });
  return (await savingsPockets())[0].id;
}
/** The rest of the example: 20 %, rent 900 €, salary of 2,000 € on 5 Dec. */
async function firstCycle(): Promise<void> {
  await saveSavingsPercent(db, 20);
  await addFixedCost(db, rent);
  await recordMovement(db, movement('salary', 200000, '2026-12-05'));
}

/** The home screen as text-free numbers. */
async function home() {
  const { balanceCents, canSpendCents, savings } = await loadHome(db);
  return { balanceCents, canSpendCents, savings };
}

describe('the setup', () => {
  it('knows that a new database has nothing', async () => {
    expect(await loadSetup(db)).toEqual({ hasData: false, firstDate: null, pockets: [] });
  });

  it('R18: 500 € and Livret A 600 € → balance 1,100 €, can spend 500 €', async () => {
    await start();

    expect((await getSettings(db)).startDate).toBe(START);
    expect(await balances(db)).toEqual({ total: 110000, free: 50000, setAside: 0 });
    expect(await home()).toMatchObject({ balanceCents: 110000, canSpendCents: 50000 });
    expect((await savingsPockets()).map(({ name }) => name)).toEqual(['Livret A']);
  });

  it('D3: a place with 0 € has no movement', async () => {
    await saveStart(db, START, { accountCents: 0, pockets: [fresh('Travel', 0)] });

    expect(await listMovements(db)).toEqual([]);
    expect(await savingsPockets()).toHaveLength(1);
  });

  it('FR-005: a failure in the middle saves nothing', async () => {
    const before = await everything();
    const broken: Db = new Proxy(db, {
      get(target, key) {
        const value = Reflect.get(target, key) as unknown;
        if (key === 'runAsync') {
          return (sql: string, ...values: never[]) =>
            sql.includes('INSERT INTO movements') && values.includes(60000 as never)
              ? Promise.reject(new Error('disk full'))
              : target.runAsync(sql, ...values);
        }
        return typeof value === 'function' ? (value as () => unknown).bind(target) : value;
      },
    });

    await expect(
      saveStart(broken, START, { accountCents: 50000, pockets: [fresh('Livret A', 60000)] }),
    ).rejects.toThrow('disk full');
    expect(await everything()).toEqual(before);
  });

  it('R28, R10: refuses a future date, a wrong amount and a repeated name', async () => {
    const before = await everything();
    await expect(saveStart(db, '2026-12-16', NONE)).rejects.toThrow('future');
    await expect(saveStart(db, START, { ...NONE, accountCents: null })).rejects.toThrow();
    await expect(
      saveStart(db, START, { ...NONE, pockets: [fresh('Travel', 0), fresh(' travel', 0)] }),
    ).rejects.toThrow();
    expect(await everything()).toEqual(before);
  });

  it('happens only once', async () => {
    await start();
    const before = await everything();
    await expect(saveStart(db, '2026-12-01', NONE)).rejects.toThrow('already set up');
    expect(await everything()).toEqual(before);
  });
});

describe('the current cycle', () => {
  it('R18: the example gives 2,100 €, 1,100 € and 400 €, with one rent payment', async () => {
    await start();
    await saveSavingsPercent(db, 20);
    await addFixedCost(db, rent);
    expect(await home()).toMatchObject({ balanceCents: 20000, canSpendCents: -40000 });

    await recordMovement(db, movement('salary', 200000, '2026-12-05'));
    expect(await home()).toMatchObject({ balanceCents: 220000, canSpendCents: 120000 });
    await recordMovement(db, movement('expense', 10000, '2026-12-08'));
    await payDueFixedCosts(db, '2026-12-15');

    const result = await home();
    expect(result).toMatchObject({ balanceCents: 210000, canSpendCents: 110000 });
    expect(result.savings).toMatchObject({ goalCents: 40000, savedCents: 0, pendingCents: 40000 });
    expect((await snapshot(db)).payments).toHaveLength(1);
  });

  it('R18: nothing is dated before the start date', async () => {
    const pocketId = await start();
    await firstCycle();
    const expense = movement('expense', 1000, START);
    const id = (await recordMovement(db, expense), (await listMovements(db)).at(-1)!.id);
    const own = (await listMovements(db)).find((m) => m.kind === 'expense' && !m.fixedPaymentId)!;
    const [cost] = (await snapshot(db)).fixedExpenses;
    const [payment] = (await snapshot(db)).payments;
    const before = await everything();
    const early = '2026-12-03';

    const { kind, ...changes } = { ...expense, date: early };
    await expect(recordMovement(db, { ...changes, kind })).rejects.toThrow('date');
    await expect(editMovement(db, own.id, changes)).rejects.toThrow('date');
    await expect(
      recordMove(db, { pocketId, direction: 'in', amountCents: 100, date: early, note: null }),
    ).rejects.toThrow('date');
    await expect(
      editPayment(db, payment.id, {
        amountCents: 90000,
        date: early,
        category: 'housing',
        note: null,
      }),
    ).rejects.toThrow('date');
    const old = { ...rent, name: 'Gym', nextDate: early };
    await expect(addFixedCost(db, old)).rejects.toThrow('nextDate');
    await expect(previewDue(db, null, old)).rejects.toThrow('nextDate');
    await expect(editFixedCost(db, cost.id, old, cost.nextDate)).rejects.toThrow('nextDate');
    expect(await everything()).toEqual(before);
    expect(id).toBeGreaterThan(0);
  });
});

it('R18: with the phone a day behind, closing a pocket does not lose its money', async () => {
  const pocketId = await start();
  const before = await everything();
  setToday('2026-12-03');
  await expect(closeSavingsPocket(db, pocketId)).rejects.toThrow('date');
  expect(await everything()).toEqual(before);
});

describe('properties', () => {
  /** Small seeded generator: the same seed always gives the same run. */
  function random(seed: number) {
    let state = seed;
    return (max: number) => {
      state = (state * 48271) % 2147483647;
      return state % max;
    };
  }

  it('SC-003: the order in which I record things does not change the result', async () => {
    const steps = [
      () => recordMovement(db, movement('salary', 200000, '2026-12-05')),
      () => addFixedCost(db, rent),
      () => recordMovement(db, movement('expense', 10000, '2026-12-08')),
      () => recordMovement(db, movement('expense', 2500, START)),
    ];
    for (let seed = 1; seed <= 25; seed++) {
      db = await createMigratedDb();
      const next = random(seed);
      await start();
      await saveSavingsPercent(db, 20);
      const order = [...steps];
      while (order.length > 0) await order.splice(next(order.length), 1)[0]();
      const result = await home();
      expect({ seed, ...result }).toMatchObject({
        seed,
        balanceCents: 207500,
        canSpendCents: 107500,
        savings: { goalCents: 40000, savedCents: 0, pendingCents: 40000 },
      });
    }
  });

  it('SC-004: after any corrections, R9 holds and no pocket is negative', async () => {
    let refused = 0;
    for (let seed = 1; seed <= 20; seed++) {
      db = await createMigratedDb();
      const next = random(seed);
      const pocketId = await start();
      await firstCycle();
      await recordMove(db, {
        pocketId,
        direction: 'out',
        amountCents: 30000,
        date: '2026-12-10',
        note: null,
      });
      for (let step = 0; step < 8; step++) {
        const { pockets } = await loadOpenings(db);
        const openings = {
          accountCents: next(100000),
          pockets: [
            ...pockets.map(({ pocket }) => ({
              pocketId: pocket.id,
              name: pocket.name,
              amountCents: next(70000),
            })),
            ...(next(4) === 0 ? [fresh(`New ${step}`, next(5000))] : []),
          ],
        };
        const before = await balances(db);
        const { effectCents, problems } = await previewOpenings(db, openings);
        if (problems.size > 0) {
          refused++;
          await expect(saveOpenings(db, openings)).rejects.toThrow('cannot be saved');
          expect(await balances(db)).toEqual(before);
        } else {
          await saveOpenings(db, openings);
          // `balances` also checks the golden rule and every pocket.
          expect((await balances(db)).total).toBe(before.total + effectCents);
        }
      }
    }
    expect(refused).toBeGreaterThan(0);
  });
});

describe('correcting the opening balances', () => {
  const save = async (
    accountCents: number,
    pocketCents: number,
    extra: ReturnType<typeof fresh>[],
  ) => {
    const { pockets } = await loadOpenings(db);
    const openings = {
      accountCents,
      pockets: [
        ...pockets.map(({ pocket }) => ({
          pocketId: pocket.id,
          name: pocket.name,
          amountCents: pocketCents,
        })),
        ...extra,
      ],
    };
    const preview = await previewOpenings(db, openings);
    return { preview, commit: () => saveOpenings(db, openings) };
  };

  it('loads what was saved', async () => {
    await start();
    expect(await loadOpenings(db)).toMatchObject({
      startDate: START,
      accountCents: 50000,
      pockets: [{ pocket: { name: 'Livret A' }, amountCents: 60000 }],
    });
  });

  it('R18, R27: 500 € → 520 € is +20 € of balance and of can spend', async () => {
    await start();
    await firstCycle();
    const { preview, commit } = await save(52000, 60000, []);
    expect(preview).toMatchObject({ effectCents: 2000, freeEffectCents: 2000 });
    await commit();

    expect(await home()).toMatchObject({ balanceCents: 222000, canSpendCents: 122000 });
    const openings = (await listMovements(db)).filter((m) => m.kind === 'opening');
    expect(openings.map((m) => m.amountCents)).toEqual([52000, 60000]);
  });

  it('a forgotten pocket adds to the balance, not to can spend nor to what is saved', async () => {
    await start();
    await firstCycle();
    const before = await home();
    await (await save(50000, 60000, [fresh('Travel', 30000)])).commit();

    const after = await home();
    expect(after.balanceCents).toBe(before.balanceCents + 30000);
    expect(after.canSpendCents).toBe(before.canSpendCents);
    expect(after.savings).toEqual(before.savings);
  });

  it('0 € removes the movement, and an amount brings it back', async () => {
    await start();
    await (await save(0, 0, [])).commit();
    expect(await listMovements(db)).toEqual([]);
    expect((await loadOpenings(db)).pockets).toHaveLength(1);
    await (await save(100, 200, [])).commit();
    expect(await balances(db)).toEqual({ total: 300, free: 100, setAside: 0 });
  });

  it('D3: a pocket whose money is already used cannot end below 0', async () => {
    const pocketId = await start();
    await recordMove(db, {
      pocketId,
      direction: 'out',
      amountCents: 40000,
      date: '2026-12-10',
      note: null,
    });
    const before = await everything();
    const { preview, commit } = await save(50000, 30000, []);

    expect(preview.problems.get(pocketId)).toMatchObject({ type: 'short', missingCents: 10000 });
    await expect(commit()).rejects.toThrow('cannot be saved');
    expect(await everything()).toEqual(before);
    await (await save(50000, 40000, [])).commit();
  });

  it('R10: a closed pocket keeps its opening balance, and the rest can still change', async () => {
    const pocketId = await start();
    await closeSavingsPocket(db, pocketId);
    expect((await save(50000, 50000, [])).preview.problems.get(pocketId)).toMatchObject({
      type: 'closed',
    });
    await (await save(70000, 60000, [])).commit();
    expect((await balances(db)).total).toBe(130000);
  });

  it('only this form changes an opening balance', async () => {
    await start();
    const [opening] = await listMovements(db);
    const changes = { amountCents: 1, date: START, category: null, note: null };
    await expect(editMovement(db, opening.id, changes)).rejects.toThrow('opening');
    await expect(removeMovement(db, opening.id)).rejects.toThrow('opening');
  });

  it('needs the setup first', async () => {
    await expect(loadOpenings(db)).rejects.toThrow('not set up');
  });
});

describe('data from before the setup', () => {
  async function testData(): Promise<void> {
    await saveSavingsPercent(db, 20);
    await addFixedCost(db, rent);
    await createPocket(db, 'Old');
    await recordMovement(db, movement('salary', 200000, '2026-12-02'));
    const pocketId = (await savingsPockets())[0].id;
    const move = { pocketId, direction: 'in', amountCents: 100, note: null } as const;
    await recordMove(db, { ...move, date: '2026-12-10' });
  }

  it('FR-013: starting from zero leaves the database like a new one', async () => {
    const empty = await everything();
    await testData();
    expect((await loadSetup(db)).hasData).toBe(true);
    await startFromZero(db);

    expect(await everything()).toEqual(empty);
    expect(await loadSetup(db)).toEqual({ hasData: false, firstDate: null, pockets: [] });
    await start();
    expect((await balances(db)).total).toBe(110000);
  });

  it('a plan, a pocket or a fixed cost alone is data too', async () => {
    await saveSavingsPercent(db, 20);
    expect((await loadSetup(db)).hasData).toBe(true);
    await startFromZero(db);
    await insertPocket(db, { name: 'Old', type: 'savings', createdAt: '2026-12-01T10:00:00Z' });
    expect((await loadSetup(db)).hasData).toBe(true);
    await startFromZero(db);
    await insertFixedExpense(db, { ...rent, paymentDay: 6, active: true });
    expect((await loadSetup(db)).hasData).toBe(true);
  });

  it('FR-013: keeping it, the start date cannot be later than the first movement', async () => {
    await testData();
    const setup = await loadSetup(db);
    expect(setup.firstDate).toBe('2026-12-02');
    const before = await everything();
    const openings = {
      accountCents: 50000,
      pockets: [{ pocketId: setup.pockets[0].id, name: 'Old', amountCents: 60000 }],
    };
    await expect(saveStart(db, '2026-12-03', openings)).rejects.toThrow('after_first');
    expect(await everything()).toEqual(before);

    const { total } = await balances(db);
    await saveStart(db, '2026-12-02', openings);
    expect((await balances(db)).total).toBe(total + 110000);
  });

  it('R18: a fixed cost due before the start date skips those payments: they are in the opening', async () => {
    await addFixedCost(db, { ...rent, nextDate: '2027-11-06' });
    const [cost] = (await snapshot(db)).fixedExpenses;
    await updateFixedExpense(db, cost.id, { ...cost, nextDate: '2026-11-06' });
    await saveStart(db, START, { accountCents: 50000, pockets: [] });

    expect((await snapshot(db)).payments).toEqual([]);
    expect((await snapshot(db)).fixedExpenses[0].nextDate).toBe('2026-12-06');
    await payDueFixedCosts(db, '2026-12-15');
    expect((await snapshot(db)).payments.map(({ date }) => date)).toEqual(['2026-12-06']);
    expect((await balances(db)).total).toBe(-40000);
  });

  it('FR-014: once it is set up, nothing can be deleted this way', async () => {
    await start();
    const before = await everything();
    await expect(startFromZero(db)).rejects.toThrow('already set up');
    expect(await everything()).toEqual(before);
  });
});

it('the settings that are not about the start stay the same', async () => {
  await updateSettings(db, { ...(await getSettings(db)), appLock: true });
  await start();
  expect(await getSettings(db)).toEqual({ startDate: START, appLock: true, theme: 'auto' });
});
