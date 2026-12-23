/**
 * @jest-environment node
 */
import type { Db } from '@/data/db';
import { listCycles } from '@/data/cycles';
import { listMovements } from '@/data/movements';
import { listPlanVersions } from '@/data/planVersions';
import { listPockets } from '@/data/pockets';
import { createMigratedDb } from '@/data/testing/nodeDb';

import { balances, setToday, snapshot as storedMoney } from '../cycle/testing';
import {
  editMovement,
  previewChange,
  recordMovement,
  removeMovement,
  type NewMovement,
} from '../movements/movementUseCases';
import { addFixedCost, saveSavingsPercent } from '../plan/planUseCases';
import {
  changePocketName,
  closeSavingsPocket,
  createPocket,
  loadPocket,
  loadSavings,
  recordMove,
  reopenSavingsPocket,
  setSavingsDone,
} from './savingsUseCases';

const TODAY = '2026-12-10';

let db: Db;
beforeEach(async () => {
  setToday(TODAY);
  db = await createMigratedDb();
});
afterEach(() => jest.useRealTimers());

async function record(kind: NewMovement['kind'], amountCents: number, date = TODAY, from?: number) {
  await recordMovement(db, {
    kind,
    amountCents,
    date,
    category: kind === 'expense' ? 'transport' : null,
    note: null,
    fromPocketId: from,
  });
  return lastId();
}
/** The last movement that I recorded: not what a salary set aside. */
const lastId = async () =>
  Math.max(...(await listMovements(db)).filter((m) => m.cycleId === null).map((m) => m.id));

/** The base example of the rules: salary 2,000 €, 20 %, fixed costs 900 € → 1,100 € free. */
async function baseExample(salaryDate = '2026-12-01') {
  await saveSavingsPercent(db, 20);
  await addFixedCost(db, {
    name: 'Rent',
    amountCents: 90000,
    frequency: 'monthly',
    nextDate: '2026-12-28',
    category: 'housing',
  });
  return record('salary', 200000, salaryDate);
}

async function pocket(name: string): Promise<number> {
  expect(await createPocket(db, name)).toBeNull();
  return (await listPockets(db)).at(-1)!.id;
}

async function move(
  pocketId: number,
  direction: 'in' | 'out',
  amountCents: number,
  date = TODAY,
): Promise<number> {
  await recordMove(db, { pocketId, direction, amountCents, date, note: null });
  return lastId();
}

const held = async (id: number) => (await loadPocket(db, id))!.balanceCents;
const pending = async () => (await loadSavings(db)).cycle?.pendingCents;
const free = async () => (await balances(db)).free;
const snapshot = async () => [await storedMoney(db), await listPockets(db)];

/** Checks that something is refused and that nothing is stored. */
async function refused(action: () => Promise<unknown>, message = 'cannot be saved') {
  const before = await snapshot();
  await expect(action()).rejects.toThrow(message);
  expect(await snapshot()).toEqual(before);
}

describe('US1: saving money in a pocket', () => {
  it('a new pocket is open and holds 0 €, with its name trimmed', async () => {
    await pocket('  Livret A ');
    const { open, closed, totalCents, cycle } = await loadSavings(db);

    expect(open).toEqual([
      { pocket: expect.objectContaining({ name: 'Livret A', type: 'savings' }), balanceCents: 0 },
    ]);
    expect([closed, totalCents, cycle]).toEqual([[], 0, null]);
  });

  it('FR-001: the name is required and unique among the open pockets', async () => {
    const livret = await pocket('Livret A');
    const travel = await pocket('Travel');

    expect(await createPocket(db, '  ')).toBe('required');
    expect(await createPocket(db, ' livret a')).toBe('taken');
    expect(await changePocketName(db, travel, 'LIVRET A')).toBe('taken');
    expect(await changePocketName(db, livret, 'livret a ')).toBeNull();
    expect((await loadSavings(db)).open.map((s) => s.pocket.name)).toEqual(['livret a', 'Travel']);
  });

  it('R11: 250 € to Livret A → free 850 €, 150 € pending, same balance', async () => {
    await baseExample();
    const livret = await pocket('Livret A');

    await move(livret, 'in', 25000);

    expect(await held(livret)).toBe(25000);
    expect(await balances(db)).toEqual({ total: 200000, free: 85000, setAside: 90000 });
    expect((await loadSavings(db)).cycle).toEqual({
      goalCents: 40000,
      savedCents: 25000,
      pendingCents: 15000,
      done: false,
    });
  });

  it('R11: 500 € → free 600 €, nothing pending', async () => {
    await baseExample();
    await move(await pocket('Livret A'), 'in', 50000);

    expect([await free(), await pending()]).toEqual([60000, 0]);
  });

  it('FR-007: 1,200 € with 1,100 € free is not saved; all of it is', async () => {
    await baseExample();
    const livret = await pocket('Livret A');

    await refused(() => move(livret, 'in', 120000));
    await move(livret, 'in', 110000);
    expect(await free()).toBe(0);
  });

  it('R28 and FR-004: no future dates, no amount of 0', async () => {
    await baseExample();
    const livret = await pocket('Livret A');

    await refused(() => move(livret, 'in', 100, '2026-12-11'), 'Invalid move');
    await refused(() => move(livret, 'in', 0), 'Invalid move');
  });

  it('only savings pockets: not the fixed costs, nor one that does not exist', async () => {
    await baseExample();
    const fixed = (await listPockets(db)).find((p) => p.type === 'fixed')!;

    await refused(() => move(fixed.id, 'out', 100), 'does not exist');
    await refused(() => move(999, 'in', 100), 'does not exist');
    expect(await loadPocket(db, fixed.id)).toBeNull();
  });

  it('FR-003: a pocket lists only its movements, most recent first', async () => {
    await baseExample();
    const [livret, travel] = [await pocket('Livret A'), await pocket('Travel')];
    const first = await move(livret, 'in', 30000, '2026-12-05');
    const last = await move(livret, 'out', 10000, '2026-12-08');
    const middle = await record('expense', 5000, '2026-12-06', livret);
    await move(travel, 'in', 100);

    expect((await loadPocket(db, livret))!.movements.map((m) => m.id)).toEqual([
      last,
      middle,
      first,
    ]);
  });
});

describe('US2: taking money back, and correcting', () => {
  it('R11: save 400 € and take out 300 € → 300 € pending', async () => {
    await baseExample();
    const livret = await pocket('Livret A');
    await move(livret, 'in', 40000);

    await move(livret, 'out', 30000);

    expect([await held(livret), await pending(), await free()]).toEqual([10000, 30000, 100000]);
  });

  it('R11: taking out savings of a previous cycle leaves the pending savings as they were', async () => {
    await baseExample('2026-11-01');
    const livret = await pocket('Livret A');
    await move(livret, 'in', 60000, '2026-11-05');
    await record('salary', 200000, '2026-12-01');

    await move(livret, 'out', 20000);

    expect(await pending()).toBe(40000);
  });

  it('R11: 400 € saved, and then 600 € of previous cycles taken out → 400 € pending', async () => {
    await baseExample('2026-11-01');
    const [livret, travel] = [await pocket('Livret A'), await pocket('Travel')];
    await move(livret, 'in', 60000, '2026-11-05');
    await record('salary', 200000, '2026-12-01');
    await move(travel, 'in', 40000);
    expect(await pending()).toBe(0);

    await move(livret, 'out', 60000);

    expect(await pending()).toBe(40000);
  });

  it('FR-006: 150 € out of a pocket with 100 € is not saved', async () => {
    await baseExample();
    const livret = await pocket('Livret A');
    await move(livret, 'in', 10000);

    await refused(() => move(livret, 'out', 15000));
  });

  it('D3: a move already spent cannot be lowered or deleted', async () => {
    await baseExample();
    const travel = await pocket('Travel');
    const id = await move(travel, 'in', 60000);
    await record('expense', 45000, TODAY, travel);
    const lower = { amountCents: 40000, date: TODAY, category: null, note: null };

    expect((await previewChange(db, id, lower)).problem).toMatchObject({ missingCents: 5000 });
    await refused(() => editMovement(db, id, lower));
    await refused(() => removeMovement(db, id));

    await editMovement(db, id, { ...lower, amountCents: 45000 });
    expect([await held(travel), await free()]).toEqual([0, 65000]);
  });

  it('FR-007: taking money out cannot be undone once that money is spent', async () => {
    await baseExample();
    const livret = await pocket('Livret A');
    await move(livret, 'in', 60000);
    const out = await move(livret, 'out', 50000);
    await record('expense', 70000);

    await refused(() => removeMovement(db, out));
  });

  it('FR-008, R27: a move of a previous cycle shows its effect on the free balance', async () => {
    await baseExample('2026-11-01');
    const livret = await pocket('Livret A');
    const id = await move(livret, 'in', 30000, '2026-11-05');
    await record('salary', 200000, '2026-12-01');

    expect(
      await previewChange(db, id, {
        amountCents: 20000,
        date: '2026-11-05',
        category: null,
        note: null,
      }),
    ).toMatchObject({ previousCycle: true, effectCents: 0, freeEffectCents: 10000, problem: null });
    expect(await previewChange(db, id, null)).toMatchObject({ freeEffectCents: 30000 });
  });

  it('D2: deleting the salary keeps my savings, and the cycle before is the current one', async () => {
    await baseExample('2026-11-01');
    const livret = await pocket('Livret A');
    const salary = await record('salary', 200000, '2026-12-01');
    await move(livret, 'in', 25000);

    await removeMovement(db, salary);

    expect(await held(livret)).toBe(25000);
    expect(await pending()).toBe(15000);
  });

  it('R18: a salary recorded late counts what I saved since its date', async () => {
    await baseExample('2026-11-01');
    const livret = await pocket('Livret A');
    await move(livret, 'in', 10000, '2026-11-20');
    await move(livret, 'in', 25000, '2026-12-05');

    await record('salary', 200000, '2026-12-05');

    expect(await pending()).toBe(15000);
  });
});

describe('US4: done for this cycle', () => {
  it('R11: pending goes to 0, the % does not change, and it can be undone', async () => {
    await baseExample();
    await move(await pocket('Livret A'), 'in', 25000);
    const plan = await listPlanVersions(db);

    await setSavingsDone(db, true);
    expect((await loadSavings(db)).cycle).toMatchObject({ pendingCents: 0, done: true });
    expect(await listPlanVersions(db)).toEqual(plan);

    await setSavingsDone(db, false);
    expect(await pending()).toBe(15000);
  });

  it('the next salary has its own goal, and the previous cycle stays done', async () => {
    await baseExample('2026-11-01');
    await setSavingsDone(db, true);

    await record('salary', 200000, '2026-12-01');

    expect(await pending()).toBe(40000);
    expect((await listCycles(db)).map((c) => c.savingsDone)).toEqual([true, false]);
  });

  it('taking money out or correcting the salary after "Done" leaves nothing pending', async () => {
    const salary = await baseExample();
    const livret = await pocket('Livret A');
    await move(livret, 'in', 25000);
    await setSavingsDone(db, true);

    await move(livret, 'out', 25000);
    await editMovement(db, salary, {
      amountCents: 250000,
      date: '2026-12-01',
      category: null,
      note: null,
    });

    expect((await loadSavings(db)).cycle).toMatchObject({ goalCents: 50000, pendingCents: 0 });
  });

  it('needs a cycle', async () => {
    await refused(() => setSavingsDone(db, true), 'no cycle');
  });
});

describe('US5: closing a pocket', () => {
  /** Livret A with 600 €: 350 € of the previous cycle and 250 € of this one. */
  async function livretWith600() {
    await baseExample('2026-11-01');
    const livret = await pocket('Livret A');
    await move(livret, 'in', 35000, '2026-11-05');
    await record('salary', 200000, '2026-12-01');
    await move(livret, 'in', 25000);
    expect(await pending()).toBe(15000);
    return livret;
  }

  it('R10: 600 €, 250 € of this cycle → free +600 €, 400 € pending, history kept', async () => {
    const livret = await livretWith600();
    const before = await free();

    await closeSavingsPocket(db, livret);

    expect((await free()) - before).toBe(60000);
    expect(await pending()).toBe(40000);
    const { open, closed, totalCents } = await loadSavings(db);
    expect([open, totalCents]).toEqual([[], 0]);
    expect(closed).toMatchObject([{ pocket: { id: livret }, balanceCents: 0 }]);
    expect((await loadPocket(db, livret))!.movements).toHaveLength(3);
  });

  it('an empty pocket closes without a move', async () => {
    const livret = await pocket('Livret A');
    await closeSavingsPocket(db, livret);

    expect(await listMovements(db)).toEqual([]);
    await refused(() => closeSavingsPocket(db, livret), 'already closed');
  });

  it('FR-016: if closing fails in the middle, nothing moves', async () => {
    const livret = await livretWith600();
    const run = db.runAsync.bind(db);
    db.runAsync = (sql: string, ...params: never[]) =>
      sql.includes('closed_at') ? Promise.reject(new Error('Disk full')) : run(sql, ...params);

    await refused(() => closeSavingsPocket(db, livret), 'Disk full');
  });

  it('FR-018: its money is locked until I reopen it', async () => {
    const livret = await livretWith600();
    const saved = await lastId();
    await closeSavingsPocket(db, livret);

    await refused(() => move(livret, 'in', 100));
    await refused(() => record('expense', 100, TODAY, livret));
    await refused(() => removeMovement(db, saved));

    expect(await reopenSavingsPocket(db, livret)).toBeNull();
    expect(await held(livret)).toBe(0);
    await move(livret, 'in', 100);
    expect(await held(livret)).toBe(100);
  });

  it('FR-017: its name can be used again, but then it cannot be reopened', async () => {
    const old = await pocket('Travel');
    await closeSavingsPocket(db, old);
    const current = await pocket('Travel');

    expect(await reopenSavingsPocket(db, old)).toBe('taken');
    await changePocketName(db, current, 'Japan');
    expect(await reopenSavingsPocket(db, old)).toBeNull();
  });
});

/** Mulberry32: random numbers that repeat with the same seed. */
function randomFrom(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

it('SC-001, SC-004: after any sequence, the golden rule holds and no pocket is negative', async () => {
  const REFUSED = /cannot be saved|already closed|automatic movement/;
  let accepted = 0;
  let refusals = 0;
  for (let seed = 1; seed <= 25; seed++) {
    db = await createMigratedDb();
    await baseExample('2026-11-01');
    const ids = [await pocket('A'), await pocket('B'), await pocket('C')];
    const random = randomFrom(seed);
    const pick = <T>(items: readonly T[]) => items[Math.floor(random() * items.length)];

    for (let step = 0; step < 40; step++) {
      const amount = 1 + Math.floor(random() * 80000);
      const date = `2026-${pick(['11-10', '11-20', '12-01', '12-09'])}`;
      const id = pick(ids);
      const all = await listMovements(db);
      if (all.length === 0) await record('salary', 200000, date);
      const movement = pick(await listMovements(db));
      const actions: [string, () => Promise<unknown>][] = [
        ['move in', () => move(id, 'in', amount, date)],
        ['move in', () => move(id, 'in', amount, date)],
        ['move out', () => move(id, 'out', amount, date)],
        ['pay from pocket', () => record('expense', amount, date, id)],
        ['pay from free', () => record('expense', amount, date)],
        ['salary', () => record('salary', 200000, date)],
        ['delete', () => removeMovement(db, movement.id)],
        ['edit', () => editMovement(db, movement.id, { ...movement, amountCents: amount, date })],
        ['reopen', () => reopenSavingsPocket(db, id)],
        [
          'close',
          async () => {
            const [freeBefore, inPocket] = [await free(), await held(id)];
            await closeSavingsPocket(db, id);
            expect(await free()).toBe(freeBefore + inPocket);
          },
        ],
      ];
      const [name, action] = pick(actions);
      try {
        await action();
        accepted++;
      } catch (error) {
        if (!REFUSED.test(String(error))) throw new Error(`Seed ${seed}, ${name}: ${error}`);
        refusals++;
      }
      // Throws if the golden rule fails or a pocket is negative.
      await balances(db).catch((error) => {
        throw new Error(`Seed ${seed}, step ${step}, ${name}: ${error}`);
      });
      for (const { balanceCents } of (await loadSavings(db)).closed) expect(balanceCents).toBe(0);
    }
  }
  // Both outcomes must be common, or the test would prove nothing.
  expect(accepted).toBeGreaterThan(300);
  expect(refusals).toBeGreaterThan(100);
});
