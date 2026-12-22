/**
 * @jest-environment node
 */
import { listCycles } from '@/data/cycles';
import type { Db } from '@/data/db';
import { listFixedExpenses } from '@/data/fixedExpenses';
import { listMovements } from '@/data/movements';
import { insertPlanVersion, listPlanVersions } from '@/data/planVersions';
import { createMigratedDb } from '@/data/testing/nodeDb';

import { editMovement, recordMovement, removeMovement } from '../movements/movementUseCases';
import {
  addFixedCost,
  cancelFixedCost,
  editFixedCost,
  findFixedCost,
  loadPlan,
  saveSavingsPercent,
  type FixedCostInput,
} from './planUseCases';

let db: Db;
beforeEach(async () => {
  db = await createMigratedDb();
});

const RENT: FixedCostInput = {
  name: 'Rent',
  amountCents: 70000,
  frequency: 'monthly',
  nextDate: '2027-01-05',
  category: 'housing',
};
const PHONE: FixedCostInput = {
  name: 'Phone',
  amountCents: 20000,
  frequency: 'monthly',
  nextDate: '2027-01-12',
  category: 'subscriptions',
};

/** Records a salary and returns its id. */
async function salary(amountCents: number, date = '2026-11-25'): Promise<number> {
  await recordMovement(db, { kind: 'salary', amountCents, date, category: null, note: null });
  return Math.max(...(await listMovements(db)).map((m) => m.id));
}

/** Adds a fixed cost and returns its id. */
async function add(input: FixedCostInput): Promise<number> {
  await addFixedCost(db, input);
  return Math.max(...(await listFixedExpenses(db)).map((f) => f.id));
}

const goals = async () => (await listCycles(db)).map((c) => c.goalCents);

describe('loading the plan', () => {
  it('starts empty, with nothing to compare', async () => {
    expect(await loadPlan(db)).toEqual({
      fixedCosts: [],
      totalCents: 0,
      savingsPercent: null,
      check: null,
      salaryCoversFixedCosts: true,
      currentGoalCents: null,
    });
  });

  it('R23: salary 2,000 €, fixed costs 900 € → 45 % of the salary, maximum 55 %', async () => {
    await salary(200000);
    await add(PHONE);
    await add(RENT);

    const plan = await loadPlan(db);
    expect(plan.fixedCosts.map((f) => f.name)).toEqual(['Rent', 'Phone']);
    expect(plan.totalCents).toBe(90000);
    expect(plan.check).toEqual({ fixedPercent: 45, maxSavingsPercent: 55, ok: true });
    expect(plan.salaryCoversFixedCosts).toBe(true);
  });

  it('without a salary, shows the total and checks nothing', async () => {
    await add(RENT);

    expect(await loadPlan(db)).toMatchObject({ totalCents: 70000, check: null });
  });

  it('R17: a cost every 4 weeks counts as one payment', async () => {
    await add({ ...RENT, name: 'Gym', amountCents: 3000, frequency: 'every_4_weeks' });

    expect((await loadPlan(db)).totalCents).toBe(3000);
  });

  it('R23: compares with the salary of the latest date, not the last one typed', async () => {
    await add(RENT);
    const latest = await salary(200000, '2026-12-05');
    await salary(100000, '2026-11-05');
    expect((await loadPlan(db)).check?.fixedPercent).toBe(35);

    await editMovement(db, latest, {
      amountCents: 280000,
      date: '2026-12-05',
      category: null,
      note: null,
    });
    expect((await loadPlan(db)).check?.fixedPercent).toBe(25);

    await removeMovement(db, latest);
    expect((await loadPlan(db)).check?.fixedPercent).toBe(70);
  });
});

describe('adding a fixed cost', () => {
  it('stores it active, with its name trimmed', async () => {
    await add({ ...RENT, name: '  Rent ' });

    expect(await listFixedExpenses(db)).toEqual([
      { ...RENT, id: expect.any(Number), active: true },
    ]);
  });

  it('R18: accepts a next payment date in the past', async () => {
    await add({ ...RENT, nextDate: '2020-01-05' });

    expect((await loadPlan(db)).fixedCosts).toHaveLength(1);
  });

  it.each([
    ['a blank name', { name: '  ' }],
    ['an amount of 0', { amountCents: 0 }],
    ['part of a cent', { amountCents: 10.5 }],
  ])('rejects %s and stores nothing', async (_what, wrong) => {
    await expect(addFixedCost(db, { ...RENT, ...wrong })).rejects.toThrow('Invalid fixed cost');
    expect(await listFixedExpenses(db)).toEqual([]);
  });

  it('R23: one that no longer leaves room for my savings is saved, with the new maximum', async () => {
    await salary(200000);
    await add(RENT);
    await add(PHONE);
    await saveSavingsPercent(db, 55);
    await add({ ...RENT, name: 'Gym', amountCents: 10000 });

    expect(await loadPlan(db)).toMatchObject({
      totalCents: 100000,
      savingsPercent: 55,
      check: { maxSavingsPercent: 50, ok: false },
    });
  });
});

describe('saving the savings %', () => {
  it('R23: with a maximum of 55 %, 60 % is not saved and 55 % is', async () => {
    await salary(200000);
    await add(RENT);
    await add(PHONE);

    expect(await saveSavingsPercent(db, 60)).toEqual({ saved: false, maxSavingsPercent: 55 });
    expect(await listPlanVersions(db)).toEqual([]);
    expect(await saveSavingsPercent(db, 56)).toEqual({ saved: false, maxSavingsPercent: 55 });
    expect(await saveSavingsPercent(db, 55)).toEqual({ saved: true });
    expect((await loadPlan(db)).savingsPercent).toBe(55);
  });

  it('R19: 20 % → 25 %: this cycle keeps 400 €, the next salary has a goal of 500 €', async () => {
    await saveSavingsPercent(db, 20);
    await salary(200000, '2026-11-25');
    await saveSavingsPercent(db, 25);
    expect(await goals()).toEqual([40000]);
    expect((await loadPlan(db)).currentGoalCents).toBe(40000);

    await salary(200000, '2026-12-22');
    expect(await goals()).toEqual([40000, 50000]);
    expect((await loadPlan(db)).currentGoalCents).toBe(50000);
  });

  it('R23: fixed costs above the salary only allow 0 %', async () => {
    await salary(80000);
    await add({ ...RENT, amountCents: 90000 });

    expect(await saveSavingsPercent(db, 1)).toEqual({ saved: false, maxSavingsPercent: 0 });
    expect(await saveSavingsPercent(db, 0)).toEqual({ saved: true });
    expect((await loadPlan(db)).salaryCoversFixedCosts).toBe(false);
  });

  it('without a salary, accepts any % up to 100', async () => {
    await add(RENT);

    expect(await saveSavingsPercent(db, 100)).toEqual({ saved: true });
  });

  it('the same % again adds nothing', async () => {
    await saveSavingsPercent(db, 20);
    await saveSavingsPercent(db, 20);
    expect(await listPlanVersions(db)).toHaveLength(1);

    // Going back to an earlier % is a change.
    await saveSavingsPercent(db, 25);
    await saveSavingsPercent(db, 20);
    expect((await listPlanVersions(db)).map((p) => p.savingsPercent)).toEqual([20, 25, 20]);
  });

  it('a new % counts even if the phone clock was set back since the last one', async () => {
    await insertPlanVersion(db, { savingsPercent: 20, createdAt: '2999-01-01T00:00:00.000Z' });
    await saveSavingsPercent(db, 25);
    expect((await loadPlan(db)).savingsPercent).toBe(25);

    await salary(200000);
    expect(await goals()).toEqual([50000]);
  });

  it.each([-1, 101, 12.5, NaN])('rejects %p', async (percent) => {
    await expect(saveSavingsPercent(db, percent)).rejects.toThrow('Invalid savings %');
    expect(await listPlanVersions(db)).toEqual([]);
  });
});

describe('correcting a fixed cost', () => {
  it('an edit updates the total, the weight and the maximum', async () => {
    await salary(200000);
    const rent = await add(RENT);
    await editFixedCost(db, rent, { ...RENT, name: ' Flat ', amountCents: 75000 });

    expect(await loadPlan(db)).toMatchObject({
      fixedCosts: [{ id: rent, name: 'Flat', active: true }],
      totalCents: 75000,
      check: { fixedPercent: 38, maxSavingsPercent: 62 },
    });
  });

  it('an edit can change every field', async () => {
    const id = await add(RENT);
    const changed: FixedCostInput = {
      name: 'Gym',
      amountCents: 3000,
      frequency: 'every_4_weeks',
      nextDate: '2027-02-01',
      category: 'health',
    };
    await editFixedCost(db, id, changed);

    expect(await findFixedCost(db, id)).toEqual({ ...changed, id, active: true });
  });

  it('an invalid edit changes nothing', async () => {
    const rent = await add(RENT);

    await expect(editFixedCost(db, rent, { ...RENT, name: '' })).rejects.toThrow(
      'Invalid fixed cost',
    );
    expect(await findFixedCost(db, rent)).toMatchObject(RENT);
  });

  it('a cancelled one does not count, but its row is kept', async () => {
    const rent = await add(RENT);
    await add(PHONE);
    await cancelFixedCost(db, rent);

    const plan = await loadPlan(db);
    expect(plan.fixedCosts.map((f) => f.name)).toEqual(['Phone']);
    expect(plan.totalCents).toBe(20000);
    expect(await listFixedExpenses(db)).toContainEqual({ ...RENT, id: rent, active: false });
  });

  it('a cancelled or unknown one cannot be found, edited or cancelled again', async () => {
    const rent = await add(RENT);
    await cancelFixedCost(db, rent);

    for (const id of [rent, 999]) {
      expect(await findFixedCost(db, id)).toBeNull();
      await expect(editFixedCost(db, id, RENT)).rejects.toThrow('no longer exists');
      await expect(cancelFixedCost(db, id)).rejects.toThrow('no longer exists');
    }
    expect(await listFixedExpenses(db)).toContainEqual({ ...RENT, id: rent, active: false });
  });

  it('SC-003: no change to the plan touches the cycles or the movements', async () => {
    await saveSavingsPercent(db, 20);
    await salary(200000);
    const before = [await listCycles(db), await listMovements(db)];

    const rent = await add(RENT);
    await editFixedCost(db, rent, { ...RENT, amountCents: 190000 });
    await saveSavingsPercent(db, 5);
    await cancelFixedCost(db, rent);

    expect([await listCycles(db), await listMovements(db)]).toEqual(before);
  });
});
