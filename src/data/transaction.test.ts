/**
 * @jest-environment node
 */
import { insertPlanVersion, listPlanVersions } from './planVersions';
import { createMigratedDb } from './testing/nodeDb';
import { inTransaction } from './transaction';

const plan = (savingsPercent: number) => ({
  savingsPercent,
  createdAt: '2026-12-23T10:00:00.000Z',
});

describe('inTransaction', () => {
  it('returns the result, and runs overlapping ones in order', async () => {
    const db = await createMigratedDb();
    const save = (percent: number) =>
      inTransaction(db, async () => {
        await insertPlanVersion(db, plan(percent));
        return percent;
      });

    expect(await Promise.all([save(1), save(2), save(3)])).toEqual([1, 2, 3]);
    expect((await listPlanVersions(db)).map((p) => p.savingsPercent)).toEqual([1, 2, 3]);
  });

  it('undoes one that fails, says so, and still runs the next one', async () => {
    const db = await createMigratedDb();
    const failing = inTransaction(db, async () => {
      await insertPlanVersion(db, plan(1));
      throw new Error('boom');
    });
    const next = inTransaction(db, () => insertPlanVersion(db, plan(2)));

    await expect(failing).rejects.toThrow('boom');
    await next;
    expect((await listPlanVersions(db)).map((p) => p.savingsPercent)).toEqual([2]);
  });
});
