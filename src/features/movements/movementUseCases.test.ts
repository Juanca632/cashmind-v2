/**
 * @jest-environment node
 */
import { listCycles } from '@/data/cycles';
import type { Db } from '@/data/db';
import { getMovement, insertMovement, listMovements } from '@/data/movements';
import { insertPlanVersion } from '@/data/planVersions';
import { closePocket, getFixedPocket, insertPocket } from '@/data/pockets';
import { createMigratedDb } from '@/data/testing/nodeDb';
import { freeBalance, pocketBalance } from '@/domain/balances';
import { addDays, EARLIEST_DATE } from '@/domain/dates';

import { loadHome } from '../home/homeUseCases';
import {
  editMovement,
  findProblem,
  loadMovements,
  newDraft,
  previewChange,
  recordMovement,
  removeMovement,
  type NewMovement,
} from './movementUseCases';
import { payDueFixedCosts } from '../cycle/cycleUseCases';
import { balances, setToday } from '../cycle/testing';
import { addFixedCost, type FixedCostInput } from '../plan/planUseCases';
import { today } from '../shared/today';

let db: Db;
beforeEach(async () => {
  db = await createMigratedDb();
});

/** Records a movement and returns its id. */
async function record(
  kind: NewMovement['kind'],
  amountCents: number,
  date: string,
  extra: Partial<NewMovement> = {},
): Promise<number> {
  const category = kind === 'expense' || kind === 'refund' ? 'eating_out' : null;
  await recordMovement(db, { kind, amountCents, date, category, note: null, ...extra });
  return Math.max(...(await listMovements(db)).map((m) => m.id));
}

/** A savings pocket that already holds money (R18: an opening balance is not income). */
async function savingsPocket(name: string, amountCents: number) {
  const createdAt = '2026-11-01T10:00:00.000Z';
  const pocket = await insertPocket(db, { name, type: 'savings', createdAt });
  const opening = { kind: 'opening', date: '2026-11-01' } as const;
  await insertMovement(db, { ...opening, amountCents, toPocketId: pocket.id });
  return pocket;
}

const balance = async () => (await loadHome(db)).balanceCents;

/** The stored movement with some changes, as the form sends it. */
async function changed(id: number, changes: Partial<NewMovement>) {
  const { amountCents, date, category, note } = (await getMovement(db, id))!;
  return { amountCents, date, category, note, ...changes };
}

/** Everything stored, to check that nothing changed. */
const snapshot = async () => [await listMovements(db), await listCycles(db)];

describe('record and load', () => {
  it('starts empty, with a balance of 0', async () => {
    expect(await loadMovements(db)).toMatchObject({ rows: [] });
  });

  it('R1: salary 2,000 € → expense 30 € → balance 1,970 €', async () => {
    await record('salary', 200000, '2026-11-25');
    await record('expense', 3000, '2026-11-26');

    expect(await balance()).toBe(197000);
  });

  it('an expense bigger than the balance is saved: the app does not block reality', async () => {
    await record('other_income', 2000, '2026-11-25');
    await record('expense', 3000, '2026-11-26');

    expect(await balance()).toBe(-1000);
  });

  it('lists the most recent date first, and the last recorded first within a day', async () => {
    await record('expense', 1, '2026-11-26');
    await record('expense', 2, '2026-11-28');
    await record('expense', 3, '2026-11-26');

    const { rows } = await loadMovements(db);
    expect(rows.map((row) => row.type === 'movement' && row.movement.amountCents)).toEqual([
      2, 3, 1,
    ]);
  });

  it('trims the note and stores an empty one as null', async () => {
    const withNote = await record('expense', 100, '2026-11-26', { note: '  Pizza ' });
    const blank = await record('expense', 100, '2026-11-26', { note: '   ' });

    expect((await getMovement(db, withNote))?.note).toBe('Pizza');
    expect((await getMovement(db, blank))?.note).toBeNull();
  });

  it('R28: accepts today and rejects tomorrow', async () => {
    await record('expense', 100, today());

    await expect(record('expense', 100, addDays(today(), 1))).rejects.toThrow(/date/);
    expect(await listMovements(db)).toHaveLength(1);
  });

  it('R22: rejects an expense without a category', async () => {
    await expect(record('expense', 100, '2026-11-26', { category: null })).rejects.toThrow(
      /category/,
    );
    expect(await listMovements(db)).toEqual([]);
  });
});

describe('income', () => {
  it('R12: only the salary opens a cycle, on its own date', async () => {
    const salary = await record('salary', 200000, '2026-11-25');
    await record('other_income', 5000, '2026-12-03');
    await record('refund', 3000, '2026-12-04');

    expect(await balance()).toBe(208000);
    expect(await listCycles(db)).toEqual([
      expect.objectContaining({ salaryMovementId: salary, startDate: '2026-11-25' }),
    ]);
  });

  it('without a plan the goal is 0 and nothing is set aside', async () => {
    await record('salary', 200000, '2026-11-25');

    expect(await listCycles(db)).toEqual([
      expect.objectContaining({ savingsPercent: 0, goalCents: 0, fixedReservedCents: 0 }),
    ]);
    expect(await listMovements(db)).toHaveLength(1);
  });

  it('R3, R19: uses the latest savings %', async () => {
    await insertPlanVersion(db, { savingsPercent: 10, createdAt: '2026-11-01T09:00:00.000Z' });
    await insertPlanVersion(db, { savingsPercent: 20, createdAt: '2026-11-02T09:00:00.000Z' });
    await record('salary', 200000, '2026-11-25');

    expect((await listCycles(db))[0]).toMatchObject({ savingsPercent: 20, goalCents: 40000 });
  });

  it('saves the salary and its cycle together or not at all', async () => {
    await db.execAsync('DROP TABLE plan_versions');

    await expect(record('salary', 200000, '2026-11-25')).rejects.toThrow();
    expect(await snapshot()).toEqual([[], []]);
  });
});

describe('edit and delete', () => {
  /** Two cycles, with an expense in each one. */
  async function twoCycles() {
    await insertPlanVersion(db, { savingsPercent: 20, createdAt: '2026-10-01T09:00:00.000Z' });
    const oldSalary = await record('salary', 200000, '2026-10-25');
    const oldExpense = await record('expense', 5000, '2026-11-10');
    const salary = await record('salary', 200000, '2026-11-25');
    const expense = await record('expense', 5000, '2026-11-26');
    return { oldSalary, oldExpense, salary, expense };
  }

  it('R27: an expense of 50 € in a previous cycle changed to 15 € → +35 €', async () => {
    const { oldExpense } = await twoCycles();
    const changes = await changed(oldExpense, { amountCents: 1500 });
    const before = await balance();
    const stored = await snapshot();

    expect(await previewChange(db, oldExpense, changes)).toMatchObject({
      problem: null,
      previousCycle: true,
      effectCents: 3500,
      deletesCycle: false,
    });
    expect(await snapshot()).toEqual(stored);

    const cycles = await listCycles(db);
    await editMovement(db, oldExpense, changes);
    expect(await balance()).toBe(before + 3500);
    // R27: the goals are a snapshot.
    expect(await listCycles(db)).toEqual(cycles);
  });

  it('deleting it previews +50 €', async () => {
    const { oldExpense } = await twoCycles();
    const before = await balance();

    expect(await previewChange(db, oldExpense, null)).toMatchObject({
      problem: null,
      previousCycle: true,
      effectCents: 5000,
      deletesCycle: false,
    });
    await removeMovement(db, oldExpense);
    expect(await balance()).toBe(before + 5000);
  });

  it('a movement of the current cycle is not in a previous one', async () => {
    const { expense } = await twoCycles();

    const preview = await previewChange(db, expense, await changed(expense, { amountCents: 1 }));
    expect(preview.previousCycle).toBe(false);
  });

  it('moving an expense to a previous cycle counts as a previous cycle', async () => {
    const { expense } = await twoCycles();
    const changes = await changed(expense, { date: '2026-11-24' });

    expect(await previewChange(db, expense, changes)).toMatchObject({
      previousCycle: true,
      effectCents: 0,
    });
  });

  it('moving the current salary one day earlier moves its cycle, which is still current', async () => {
    const { salary } = await twoCycles();
    const changes = await changed(salary, { date: '2026-11-24' });

    expect((await previewChange(db, salary, changes)).previousCycle).toBe(false);
    await editMovement(db, salary, changes);
    expect((await listCycles(db)).at(-1)?.startDate).toBe('2026-11-24');
  });

  it('D2: changing a salary recalculates the goal of its cycle with the stored %', async () => {
    const { oldSalary } = await twoCycles();
    await insertPlanVersion(db, { savingsPercent: 50, createdAt: '2026-12-01T09:00:00.000Z' });

    await editMovement(db, oldSalary, await changed(oldSalary, { amountCents: 250000 }));

    expect((await listCycles(db)).map((c) => c.goalCents)).toEqual([50000, 40000]);
  });

  it('D2: deleting a salary deletes its cycle and keeps the other movements', async () => {
    const { oldSalary, oldExpense, salary, expense } = await twoCycles();

    expect((await previewChange(db, salary, null)).deletesCycle).toBe(true);
    await removeMovement(db, salary);

    expect((await listCycles(db)).map((c) => c.salaryMovementId)).toEqual([oldSalary]);
    expect((await listMovements(db)).map((m) => m.id)).toEqual([oldSalary, oldExpense, expense]);
  });

  it('keeps the pocket of the movement', async () => {
    const pocket = await savingsPocket('Travel', 70000);
    const id = await record('expense', 70000, '2026-11-05', { fromPocketId: pocket.id });

    const { fromPocketId: _unchanged, ...changes } = await changed(id, { amountCents: 60000 });
    await editMovement(db, id, changes);

    expect(await getMovement(db, id)).toMatchObject({
      amountCents: 60000,
      fromPocketId: pocket.id,
    });
  });

  it('rejects an invalid edit and changes nothing', async () => {
    const { expense } = await twoCycles();
    const stored = await snapshot();

    await expect(
      editMovement(db, expense, await changed(expense, { date: addDays(today(), 1) })),
    ).rejects.toThrow(/date/);
    expect(await snapshot()).toEqual(stored);
  });
});

describe('a salary with fixed costs', () => {
  const RENT: FixedCostInput = {
    name: 'Rent',
    amountCents: 70000,
    frequency: 'monthly',
    nextDate: '2026-12-05',
    category: 'housing',
  };
  const PHONE: FixedCostInput = {
    ...RENT,
    name: 'Phone',
    amountCents: 20000,
    nextDate: '2027-01-12',
  };

  beforeEach(async () => {
    setToday('2026-12-01');
    await insertPlanVersion(db, { savingsPercent: 20, createdAt: '2026-10-01T09:00:00.000Z' });
    await addFixedCost(db, RENT);
    await addFixedCost(db, PHONE);
  });
  afterEach(() => jest.useRealTimers());

  async function recordSalary(amountCents: number, date: string) {
    const input = { kind: 'salary' as const, amountCents, date, category: null, note: null };
    const result = await recordMovement(db, input);
    const id = (await listMovements(db)).find((m) => m.kind === 'salary' && m.date === date)!.id;
    return { ...result, id };
  }

  async function openOn(date: string) {
    setToday(date);
    await payDueFixedCosts(db, date);
  }

  it('R3, R4: 2,000 € → 900 € set aside in one row, and a goal of 400 €', async () => {
    expect((await recordSalary(200000, '2026-12-01')).salaryCoversFixedCosts).toBe(true);

    expect(await balances(db)).toEqual({ total: 200000, free: 110000, setAside: 90000 });
    const [cycle] = await listCycles(db);
    expect(cycle).toMatchObject({ goalCents: 40000, fixedReservedCents: 90000 });
    const { rows } = await loadMovements(db);
    expect(rows).toHaveLength(2);
    expect(rows).toContainEqual({
      type: 'setAside',
      cycleId: cycle.id,
      date: '2026-12-01',
      amountCents: 90000,
    });
  });

  it('R24: 1,100 € → goal 200 €; 800 € → goal 0 € and a warning', async () => {
    expect(await recordSalary(110000, '2026-11-01')).toMatchObject({
      salaryCoversFixedCosts: true,
    });
    expect(await recordSalary(80000, '2026-12-01')).toMatchObject({
      salaryCoversFixedCosts: false,
    });
    expect((await listCycles(db)).map((c) => c.goalCents)).toEqual([20000, 0]);
    // Anything else never warns.
    expect(
      await recordMovement(db, {
        kind: 'other_income',
        amountCents: 100,
        date: '2026-12-01',
        category: null,
        note: null,
      }),
    ).toEqual({ salaryCoversFixedCosts: true });
  });

  it('saves the salary, its cycle and the money set aside together or not at all', async () => {
    const stored = await snapshot();
    const runAsync = db.runAsync.bind(db);
    db.runAsync = (sql, ...params) => {
      // The last thing written.
      if (sql.includes('INSERT INTO movements') && params.includes(20000)) throw new Error('off');
      return runAsync(sql, ...params);
    };
    await expect(recordSalary(200000, '2026-12-01')).rejects.toThrow('off');
    expect(await snapshot()).toEqual(stored);
  });

  it('D2, R18: recorded on 15 Dec with date 5 Dec → the rent comes out of what it set aside', async () => {
    await openOn('2026-12-15');
    expect(await balances(db)).toEqual({ total: -70000, free: -70000, setAside: 0 });

    const { id } = await recordSalary(200000, '2026-12-05');
    expect(await balances(db)).toEqual({ total: 130000, free: 110000, setAside: 20000 });

    // And if I then delete it, the rent stays and comes out of the free balance.
    await removeMovement(db, id);
    expect(await balances(db)).toEqual({ total: -70000, free: -70000, setAside: 0 });
    expect((await loadMovements(db)).rows.map((row) => row.type)).toEqual(['payment']);
  });

  it('D2: 2,000 € → 2,500 €: goal 500 €, and 900 € still set aside', async () => {
    const { id } = await recordSalary(200000, '2026-12-01');
    await editMovement(db, id, await salaryChanges(id, { amountCents: 250000 }));

    expect((await listCycles(db))[0]).toMatchObject({
      goalCents: 50000,
      fixedReservedCents: 90000,
    });
    expect((await balances(db)).setAside).toBe(90000);
  });

  it('a new date moves the money set aside, and the payments since then take it', async () => {
    await openOn('2026-12-15');
    const { id } = await recordSalary(200000, '2026-12-06');
    expect((await balances(db)).setAside).toBe(90000);

    await editMovement(db, id, await salaryChanges(id, { date: '2026-12-05' }));
    expect((await balances(db)).setAside).toBe(20000);

    await editMovement(db, id, await salaryChanges(id, { date: '2026-12-06' }));
    expect((await balances(db)).setAside).toBe(90000);
  });

  it('FR-013: what a salary set aside, and the parts of a payment, cannot be changed alone', async () => {
    await recordSalary(200000, '2026-12-01');
    await openOn('2026-12-15');
    const stored = await snapshot();
    const automatic = (await listMovements(db)).filter((m) => m.kind !== 'salary');
    expect(automatic).toHaveLength(3);

    for (const { id } of automatic) {
      await expect(removeMovement(db, id)).rejects.toThrow('automatic');
      await expect(editMovement(db, id, await salaryChanges(id, {}))).rejects.toThrow('automatic');
    }
    expect(await snapshot()).toEqual(stored);
  });

  async function salaryChanges(id: number, changes: Partial<NewMovement>) {
    const { amountCents, date, category, note } = (await getMovement(db, id))!;
    return { amountCents, date, category, note, ...changes };
  }

  it('SC-003: every order of recording gives the same balances', async () => {
    const salaries = [
      [200000, '2026-12-05'],
      [210000, '2026-12-28'],
      [190000, '2027-01-12'],
    ] as const;
    const orders: number[][] = [
      [0, 1, 2],
      [0, 2, 1],
      [1, 0, 2],
      [1, 2, 0],
      [2, 0, 1],
      [2, 1, 0],
    ];
    const results = new Set<string>();
    // Each salary is recorded before or after the payments of its days.
    for (const order of orders) {
      for (const payAfter of [0, 1, 2, 3]) {
        db = await createMigratedDb();
        setToday('2026-12-01');
        await addFixedCost(db, RENT);
        await addFixedCost(db, PHONE);
        setToday('2027-01-20');
        for (const [i, which] of order.entries()) {
          if (i === payAfter) await openOn('2027-01-20');
          const [amountCents, date] = salaries[which];
          await recordSalary(amountCents, date);
        }
        await openOn('2027-01-20');
        results.add(JSON.stringify(await balances(db)));
      }
    }
    // 6,000 € − 2 rents − 1 phone; set aside: 3 × 900 € − 1,600 €.
    expect([...results]).toEqual([
      JSON.stringify({ total: 440000, free: 330000, setAside: 110000 }),
    ]);
  });
});

describe('paying from a savings pocket (R26)', () => {
  const held = async (id: number) => pocketBalance(await listMovements(db), id, EARLIEST_DATE);
  const free = async () => freeBalance(await listMovements(db), EARLIEST_DATE);

  beforeEach(async () => {
    await insertPlanVersion(db, { savingsPercent: 20, createdAt: '2026-11-01T10:00:00.000Z' });
    await record('salary', 200000, '2026-11-25');
  });

  it('Travel 600 € → flight 450 € → Travel 150 €; free balance and pending do not change', async () => {
    const travel = await savingsPocket('Travel', 60000);

    await record('expense', 45000, '2026-11-26', { fromPocketId: travel.id });

    expect(await held(travel.id)).toBe(15000);
    expect(await free()).toBe(200000);
    expect((await loadHome(db)).savings).toMatchObject({ savedCents: 0, pendingCents: 40000 });
    expect(await balance()).toBe(215000);
  });

  it('a flight of 650 € is not saved, and says that Travel holds 600 €', async () => {
    const travel = await savingsPocket('Travel', 60000);
    const stored = await snapshot();
    const input = { ...expense(65000), fromPocketId: travel.id };

    expect(await findProblem(db, newDraft(input))).toMatchObject({
      type: 'short',
      availableCents: 60000,
    });
    await expect(recordMovement(db, input)).rejects.toThrow('cannot be saved');
    expect(await snapshot()).toEqual(stored);
  });

  it('an expense changes its place: the money goes back to one and comes out of the other', async () => {
    const travel = await savingsPocket('Travel', 60000);
    const id = await record('expense', 45000, '2026-11-26');
    expect(await free()).toBe(155000);

    await editMovement(db, id, await changed(id, { fromPocketId: travel.id }));
    expect([await free(), await held(travel.id)]).toEqual([200000, 15000]);

    await editMovement(db, id, await changed(id, { fromPocketId: null }));
    expect([await free(), await held(travel.id)]).toEqual([155000, 60000]);
  });

  it('deleting the expense gives the money back to its pocket', async () => {
    const travel = await savingsPocket('Travel', 60000);
    const id = await record('expense', 45000, '2026-11-26', { fromPocketId: travel.id });

    await removeMovement(db, id);

    expect([await free(), await held(travel.id)]).toEqual([200000, 60000]);
  });

  it('R10: with the pocket closed, only the note and the category can change', async () => {
    const travel = await savingsPocket('Travel', 60000);
    const id = await record('expense', 60000, '2026-11-26', { fromPocketId: travel.id });
    await closePocket(db, travel.id, '2026-11-27T10:00:00.000Z');
    const closed = { type: 'closed', pocketId: travel.id };

    const cheaper = await changed(id, { amountCents: 100 });
    expect((await previewChange(db, id, cheaper)).problem).toEqual(closed);
    await expect(editMovement(db, id, cheaper)).rejects.toThrow('cannot be saved');
    expect((await previewChange(db, id, null)).problem).toEqual(closed);
    await expect(removeMovement(db, id)).rejects.toThrow('cannot be saved');

    await editMovement(db, id, await changed(id, { note: 'To Rome', category: 'leisure' }));
    expect(await getMovement(db, id)).toMatchObject({ note: 'To Rome', category: 'leisure' });
  });

  it('only an expense, and only from a savings pocket', async () => {
    const travel = await savingsPocket('Travel', 60000);
    const fixed = await getFixedPocket(db);
    const stored = await snapshot();
    const income = { kind: 'other_income', category: null } as const;

    await expect(
      recordMovement(db, { ...expense(1), ...income, fromPocketId: travel.id }),
    ).rejects.toThrow('cannot be paid from');
    await expect(recordMovement(db, { ...expense(1), fromPocketId: fixed.id })).rejects.toThrow(
      'cannot be paid from',
    );
    expect(await snapshot()).toEqual(stored);
  });

  const expense = (amountCents: number): NewMovement => ({
    kind: 'expense',
    amountCents,
    date: '2026-11-26',
    category: 'transport',
    note: null,
  });
});
