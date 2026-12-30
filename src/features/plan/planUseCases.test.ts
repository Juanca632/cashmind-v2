/**
 * @jest-environment node
 */
import { listCycles } from '@/data/cycles';
import type { Db } from '@/data/db';
import { listFixedExpenses } from '@/data/fixedExpenses';
import { listFixedPayments } from '@/data/fixedPayments';
import { listMovements } from '@/data/movements';
import { insertPlanVersion, listPlanVersions } from '@/data/planVersions';
import { createMigratedDb } from '@/data/testing/nodeDb';
import { addDays } from '@/domain/dates';

import { editPayment, payDueFixedCosts, removePayment } from '../cycle/cycleUseCases';
import { balances, setToday, snapshot } from '../cycle/testing';
import { editMovement, recordMovement, removeMovement } from '../movements/movementUseCases';
import {
  addFixedCost,
  cancelFixedCost,
  editFixedCost,
  findFixedCost,
  loadPlan,
  previewDue,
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
  nextDate: '2099-01-05',
  category: 'housing',
};
const PHONE: FixedCostInput = {
  name: 'Phone',
  amountCents: 20000,
  frequency: 'monthly',
  nextDate: '2099-01-12',
  category: 'subscriptions',
};

/** Records a salary and returns its id. */
async function salary(amountCents: number, date = '2026-11-25'): Promise<number> {
  await recordMovement(db, { kind: 'salary', amountCents, date, category: null, note: null });
  const salaries = (await listMovements(db)).filter((m) => m.kind === 'salary');
  return Math.max(...salaries.map((m) => m.id));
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
      split: null,
      salaryCoversFixedCosts: true,
      currentGoalCents: null,
      setAsideCents: 0,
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
      { ...RENT, id: expect.any(Number), paymentDay: 5, active: true },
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
      nextDate: '2099-02-01',
      category: 'health',
    };
    await editFixedCost(db, id, changed);

    expect(await findFixedCost(db, id)).toEqual({
      ...changed,
      id,
      paymentDay: 1,
      active: true,
    });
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
    expect(await listFixedExpenses(db)).toContainEqual({
      ...RENT,
      id: rent,
      paymentDay: 5,
      active: false,
    });
  });

  it('a cancelled or unknown one cannot be found, edited or cancelled again', async () => {
    const rent = await add(RENT);
    await cancelFixedCost(db, rent);

    for (const id of [rent, 999]) {
      expect(await findFixedCost(db, id)).toBeNull();
      await expect(editFixedCost(db, id, RENT)).rejects.toThrow('no longer exists');
      await expect(cancelFixedCost(db, id)).rejects.toThrow('no longer exists');
    }
    expect(await listFixedExpenses(db)).toContainEqual({
      ...RENT,
      id: rent,
      paymentDay: 5,
      active: false,
    });
  });

  it('SC-003: no change to the plan touches the cycles, and a cancelled cost leaves no trace', async () => {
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

describe('changing the plan during the cycle (R17)', () => {
  const DUE_RENT: FixedCostInput = { ...RENT, nextDate: '2026-12-05' };
  const GYM: FixedCostInput = {
    ...RENT,
    name: 'Gym',
    amountCents: 3000,
    frequency: 'every_4_weeks',
    nextDate: '2026-12-20',
  };

  beforeEach(() => setToday('2026-12-01'));
  afterEach(() => jest.useRealTimers());

  const setAside = async () => (await balances(db)).setAside;
  async function openOn(date: string) {
    setToday(date);
    await payDueFixedCosts(db, date);
  }

  it('900 € → rent 750 € (950 €) → no phone (750 €) → gym (780 €), with the same goal', async () => {
    await saveSavingsPercent(db, 20);
    const rent = await add(DUE_RENT);
    const phone = await add(PHONE);
    await salary(200000, '2026-12-01');
    const cycles = await listCycles(db);
    expect((await loadPlan(db)).setAsideCents).toBe(90000);

    await editFixedCost(db, rent, { ...DUE_RENT, amountCents: 75000 });
    expect(await setAside()).toBe(95000);
    await cancelFixedCost(db, phone);
    expect(await setAside()).toBe(75000);
    await add(GYM);
    expect(await setAside()).toBe(78000);

    expect(await listCycles(db)).toEqual(cycles);
    expect((await balances(db)).total).toBe(200000);
  });

  it('one already paid this cycle moves nothing until the next salary', async () => {
    const rent = await add(DUE_RENT);
    await add(PHONE);
    await salary(200000, '2026-12-01');
    await openOn('2026-12-10');
    const before = await balances(db);
    expect(before.setAside).toBe(20000);

    const { nextDate } = (await findFixedCost(db, rent))!;
    await editFixedCost(db, rent, { ...DUE_RENT, nextDate, amountCents: 75000 });
    expect(await balances(db)).toEqual(before);

    await salary(200000, '2026-12-10');
    expect(await setAside()).toBe(20000 + 95000);
    await cancelFixedCost(db, rent);
    expect(await setAside()).toBe(20000 + 20000);
    await cancelFixedCost(db, (await loadPlan(db)).fixedCosts[0].id);
    expect(await setAside()).toBe(0);
  });

  it('cancelling one already paid keeps its payment and gives nothing back', async () => {
    const rent = await add(DUE_RENT);
    await salary(200000, '2026-12-01');
    await openOn('2026-12-05');
    const before = await balances(db);
    await cancelFixedCost(db, rent);
    await openOn('2027-03-01');

    expect(await balances(db)).toEqual(before);
    expect(await listFixedPayments(db)).toHaveLength(1);
  });

  it('a cycle from before F3 has nothing set aside, and an edit does not change that', async () => {
    await salary(200000, '2026-12-01');
    const rent = await add(DUE_RENT);
    await db.execAsync('DELETE FROM movements WHERE cycle_id IS NOT NULL');

    await editFixedCost(db, rent, { ...DUE_RENT, amountCents: 75000 });
    expect(await setAside()).toBe(0);
    await openOn('2026-12-05');
    expect(await balances(db)).toEqual({ total: 125000, free: 125000, setAside: 0 });
  });

  it('FR-016: a date in the past says how many payments it records, and then records them', async () => {
    await salary(200000, '2026-12-01');
    setToday('2026-12-10');
    const late: FixedCostInput = { ...RENT, nextDate: '2026-10-05' };
    const stored = await snapshot(db);
    expect(await previewDue(db, null, late)).toEqual({ count: 3, totalCents: 210000 });
    expect(await snapshot(db)).toEqual(stored);

    const rent = await add(late);
    expect((await listFixedPayments(db)).map((p) => p.dueDate)).toEqual([
      '2026-10-05',
      '2026-11-05',
      '2026-12-05',
    ]);
    // Only the payment of this cycle was set aside.
    expect(await balances(db)).toEqual({ total: -10000, free: -10000, setAside: 0 });

    // The payments already made are not announced again.
    expect(await previewDue(db, rent, { ...late, nextDate: '2026-09-05' })).toEqual({
      count: 1,
      totalCents: 70000,
    });
    expect((await previewDue(db, null, GYM)).count).toBe(0);
    expect((await previewDue(db, null, { ...GYM, nextDate: '2026-12-10' })).count).toBe(1);
  });

  it('R17: the 31st survives February unless I choose another date', async () => {
    const id = await add({ ...RENT, nextDate: '2026-12-31' });
    await openOn('2027-02-01');
    const shown = (await findFixedCost(db, id))!;
    expect(shown).toMatchObject({ nextDate: '2027-02-28', paymentDay: 31 });

    await editFixedCost(db, id, { ...shown, name: 'Flat' }, shown.nextDate);
    expect(await findFixedCost(db, id)).toMatchObject({ name: 'Flat', paymentDay: 31 });

    // The payment of 28 Feb is recorded while the form is still open with that date.
    await openOn('2027-03-01');
    await editFixedCost(db, id, { ...shown, name: 'House' }, shown.nextDate);
    expect(await findFixedCost(db, id)).toMatchObject({ nextDate: '2027-03-31', paymentDay: 31 });

    await editFixedCost(db, id, { ...shown, nextDate: '2027-04-15' }, shown.nextDate);
    expect(await findFixedCost(db, id)).toMatchObject({ nextDate: '2027-04-15', paymentDay: 15 });
  });
});

describe('what is set aside belongs to one fixed cost (R17)', () => {
  const cost = (name: string, amountCents: number, nextDate: string): FixedCostInput => ({
    name,
    amountCents,
    nextDate,
    frequency: 'monthly',
    category: 'other',
  });
  async function openOn(date: string) {
    setToday(date);
    await payDueFixedCosts(db, date);
  }
  afterEach(() => jest.useRealTimers());

  it('a cost added later is set aside, even if another payment came from the free balance', async () => {
    setToday('2026-12-01');
    await add({ ...cost('Gym', 3000, '2026-12-05'), frequency: 'every_4_weeks' });
    await salary(200000, '2026-12-01');
    await openOn('2027-01-03');
    expect(await balances(db)).toEqual({ total: 194000, free: 194000, setAside: 0 });

    await add(cost('Phone', 3000, '2027-01-20'));
    expect(await balances(db)).toEqual({ total: 194000, free: 191000, setAside: 3000 });
  });

  it('cancelling gives back what two salaries set aside, before or after a payment', async () => {
    for (const [day, setAside] of [
      ['2026-12-24', 140000],
      ['2026-12-28', 70000],
    ] as const) {
      db = await createMigratedDb();
      setToday('2026-11-28');
      const rent = await add(cost('Rent', 70000, '2026-12-27'));
      await salary(200000, '2026-11-28');
      setToday('2026-12-23');
      await salary(200000, '2026-12-23');
      await openOn(day);
      expect((await balances(db)).setAside).toBe(setAside);

      await cancelFixedCost(db, rent);
      expect((await balances(db)).setAside).toBe(0);
    }
  });

  it('a payment that the bank charged after the new salary does not count as the next one', async () => {
    setToday('2026-12-01');
    const rent = await add(cost('Rent', 70000, '2026-12-31'));
    await salary(200000, '2026-12-01');
    await openOn('2027-01-02');
    await salary(200000, '2027-01-01');
    const [payment] = await listFixedPayments(db);
    await editPayment(db, payment.id, { ...payment, date: '2027-01-02' });

    await editFixedCost(db, rent, cost('Rent', 75000, '2027-01-31'));
    expect((await balances(db)).setAside).toBe(75000);
    await cancelFixedCost(db, rent);
    expect((await balances(db)).setAside).toBe(0);
  });

  it('a date that was already paid can be chosen again to go back to its day', async () => {
    setToday('2026-12-01');
    const rent = await add(cost('Rent', 70000, '2026-12-05'));
    await openOn('2026-12-06');
    await editFixedCost(db, rent, cost('Rent', 70000, '2027-01-20'), '2027-01-05');
    await editFixedCost(db, rent, cost('Rent', 70000, '2026-12-05'), '2027-01-20');

    expect(await findFixedCost(db, rent)).toMatchObject({ nextDate: '2027-01-05', paymentDay: 5 });
    expect(await listFixedPayments(db)).toHaveLength(1);
  });

  it('D2: deleting a repeated salary keeps what was set aside for a cost added after it', async () => {
    setToday('2026-12-01');
    await salary(200000, '2026-12-01');
    const repeated = await salary(200000, '2026-12-01');
    await add(cost('Rent', 70000, '2026-12-31'));
    await removeMovement(db, repeated);
    expect(await balances(db)).toEqual({ total: 200000, free: 130000, setAside: 70000 });

    await removeMovement(db, await salary(1, '2026-12-01'));
    expect((await balances(db)).setAside).toBe(70000);
  });
});

describe('SC-002', () => {
  it('after any sequence of changes the balances add up and nothing set aside is negative', async () => {
    let seed = 7;
    const random = (max: number) => {
      seed = (seed * 48271) % 2147483647;
      return seed % max;
    };
    for (let run = 0; run < 15; run++) {
      db = await createMigratedDb();
      let day = '2026-01-01';
      for (let step = 0; step < 25; step++) {
        day = addDays(day, random(12));
        setToday(day);
        await payDueFixedCosts(db, day);
        const past = addDays(day, -random(40));
        const cost: FixedCostInput = {
          name: 'Cost',
          amountCents: 1 + random(90000),
          frequency: random(2) ? 'monthly' : 'every_4_weeks',
          nextDate: addDays(day, random(50) - 20),
          category: 'other',
        };
        const active = (await loadPlan(db)).fixedCosts;
        const fixed = active[random(active.length || 1)];
        const paid = (await listFixedPayments(db)).filter((p) => p.amountCents > 0);
        const payment = paid[random(paid.length || 1)];
        const salaries = (await listMovements(db)).filter((m) => m.kind === 'salary');
        const income = salaries[random(salaries.length || 1)];
        const action = random(8);
        if (action === 0) await addFixedCost(db, cost);
        else if (action === 1) await salary(1 + random(250000), past);
        else if (action === 2 && fixed) await editFixedCost(db, fixed.id, cost);
        else if (action === 3 && fixed) await cancelFixedCost(db, fixed.id);
        else if (action === 4 && payment) {
          await editPayment(db, payment.id, {
            ...payment,
            amountCents: 1 + random(90000),
            date: past,
          });
        } else if (action === 5 && payment) await removePayment(db, payment.id);
        else if (action === 6 && income) {
          await editMovement(db, income.id, {
            ...income,
            amountCents: 1 + random(250000),
            date: past,
          });
        } else if (action === 7 && income) await removeMovement(db, income.id);
        // Throws if R9 fails or the pocket is negative.
        await balances(db);
      }
    }
    jest.useRealTimers();
  });
});
