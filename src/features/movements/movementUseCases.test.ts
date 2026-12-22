/**
 * @jest-environment node
 */
import { listCycles } from '@/data/cycles';
import type { Db } from '@/data/db';
import { getMovement, insertMovement, listMovements } from '@/data/movements';
import { insertPlanVersion } from '@/data/planVersions';
import { getFixedPocket } from '@/data/pockets';
import { createMigratedDb } from '@/data/testing/nodeDb';
import { addDays } from '@/domain/dates';

import {
  editMovement,
  loadMovements,
  previewChange,
  recordMovement,
  removeMovement,
  type NewMovement,
} from './movementUseCases';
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

const balance = async () => (await loadMovements(db)).balanceCents;

/** Everything stored, to check that nothing changed. */
const snapshot = async () => [await listMovements(db), await listCycles(db)];

describe('record and load', () => {
  it('starts empty, with a balance of 0', async () => {
    expect(await loadMovements(db)).toEqual({ movements: [], balanceCents: 0 });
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

    const { movements } = await loadMovements(db);
    expect(movements.map((m) => m.amountCents)).toEqual([2, 3, 1]);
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

  /** The stored movement with some changes, as the form sends it. */
  async function changed(id: number, changes: Partial<NewMovement>) {
    const { amountCents, date, category, note } = (await getMovement(db, id))!;
    return { amountCents, date, category, note, ...changes };
  }

  it('R27: an expense of 50 € in a previous cycle changed to 15 € → +35 €', async () => {
    const { oldExpense } = await twoCycles();
    const changes = await changed(oldExpense, { amountCents: 1500 });
    const before = await balance();
    const stored = await snapshot();

    expect(await previewChange(db, oldExpense, changes)).toEqual({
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

    expect(await previewChange(db, oldExpense, null)).toEqual({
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

  it('keeps the links of the movement (pocket and cycle)', async () => {
    await twoCycles();
    const pocket = await getFixedPocket(db);
    const cycle = (await listCycles(db))[0];
    const { id } = await insertMovement(db, {
      date: '2026-11-05',
      kind: 'expense',
      amountCents: 70000,
      category: 'housing',
      fromPocketId: pocket.id,
      cycleId: cycle.id,
    });

    await editMovement(db, id, await changed(id, { amountCents: 60000 }));

    expect(await getMovement(db, id)).toMatchObject({
      amountCents: 60000,
      fromPocketId: pocket.id,
      cycleId: cycle.id,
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
