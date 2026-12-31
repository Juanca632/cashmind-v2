/**
 * @jest-environment node
 */
import type { Db } from './db';
import { getCycleBySalary, insertCycle, listCycles, updateCycle } from './cycles';
import {
  getFixedExpense,
  insertFixedExpense,
  listFixedExpenses,
  updateFixedExpense,
} from './fixedExpenses';
import {
  getFixedPayment,
  insertFixedPayment,
  listFixedPayments,
  updateFixedPayment,
} from './fixedPayments';
import {
  deleteMovement,
  getMovement,
  insertMovement,
  listMovements,
  updateMovement,
} from './movements';
import { insertPlanVersion, listPlanVersions } from './planVersions';
import {
  closePocket,
  getFixedPocket,
  getPocket,
  insertPocket,
  listPockets,
  renamePocket,
  setPocketDueDate,
  reopenPocket,
} from './pockets';
import { deleteEverything } from './reset';
import { getSettings, updateSettings } from './settings';
import { createMigratedDb } from './testing/nodeDb';

// Base example of docs/business-rules.md: salary 2 000 €, savings 20 %, fixed costs 900 €.
const NOW = '2026-12-14T10:00:00.000Z';

let db: Db;
beforeEach(async () => {
  db = await createMigratedDb();
});

describe('movements', () => {
  it('stores an expense and reads it back, with optional links as null', async () => {
    const saved = await insertMovement(db, {
      date: '2026-12-06',
      kind: 'expense',
      amountCents: 3000,
      category: 'eating_out',
    });

    expect(saved).toEqual({
      id: expect.any(Number),
      date: '2026-12-06',
      kind: 'expense',
      amountCents: 3000,
      fromPocketId: null,
      toPocketId: null,
      category: 'eating_out',
      note: null,
      fixedExpenseId: null,
      fixedPaymentId: null,
      budgetId: null,
      cycleId: null,
    });
    expect(await getMovement(db, saved.id)).toEqual(saved);
  });

  it('stores a transfer from the free balance to a savings pocket (R11)', async () => {
    const livretA = await insertPocket(db, { name: 'Livret A', type: 'savings', createdAt: NOW });

    const saved = await insertMovement(db, {
      date: '2026-12-06',
      kind: 'transfer',
      amountCents: 25000,
      toPocketId: livretA.id,
    });

    expect(saved).toMatchObject({ fromPocketId: null, toPocketId: livretA.id, category: null });
  });

  it('updates and deletes a movement', async () => {
    const saved = await insertMovement(db, {
      date: '2026-11-10',
      kind: 'expense',
      amountCents: 5000,
      category: 'groceries',
    });

    await updateMovement(db, saved.id, { ...saved, amountCents: 1500, note: 'Fixed typo' });
    expect(await getMovement(db, saved.id)).toMatchObject({
      amountCents: 1500,
      note: 'Fixed typo',
    });

    await deleteMovement(db, saved.id);
    expect(await getMovement(db, saved.id)).toBeNull();
  });

  it('lists movements by date, optionally within a range', async () => {
    for (const date of ['2026-12-10', '2026-11-30', '2026-12-05']) {
      await insertMovement(db, { date, kind: 'other_income', amountCents: 100 });
    }

    const all = await listMovements(db);
    expect(all.map((m) => m.date)).toEqual(['2026-11-30', '2026-12-05', '2026-12-10']);

    // D1: balances only count movements on or after the start date.
    const fromStart = await listMovements(db, { from: '2026-12-04' });
    expect(fromStart.map((m) => m.date)).toEqual(['2026-12-05', '2026-12-10']);

    const before = await listMovements(db, { to: '2026-12-05' });
    expect(before.map((m) => m.date)).toEqual(['2026-11-30', '2026-12-05']);
  });
});

describe('pockets', () => {
  it('has the "Fixed costs" pocket from the start (R10)', async () => {
    expect(await getFixedPocket(db)).toMatchObject({ name: 'Fixed costs', type: 'fixed' });
  });

  it('finds a pocket by id, and reopens a closed one', async () => {
    const travel = await insertPocket(db, { name: 'Travel', type: 'savings', createdAt: NOW });
    await closePocket(db, travel.id, NOW);
    expect(await getPocket(db, travel.id)).toEqual({ ...travel, closedAt: NOW });

    await reopenPocket(db, travel.id);
    expect(await getPocket(db, travel.id)).toEqual(travel);
    expect(await getPocket(db, 999)).toBeNull();
  });

  it('R16: gives a budget a date, and removes it; no other pocket can have one', async () => {
    const gift = await insertPocket(db, { name: 'Gift', type: 'budget', createdAt: NOW });
    expect(gift.dueDate).toBeNull();
    await setPocketDueDate(db, gift.id, '2027-01-03');
    expect(await getPocket(db, gift.id)).toEqual({ ...gift, dueDate: '2027-01-03' });
    await setPocketDueDate(db, gift.id, null);
    expect(await getPocket(db, gift.id)).toEqual(gift);
    await expect(setPocketDueDate(db, gift.id, '3 Jan')).rejects.toThrow(/CHECK/);

    const travel = await insertPocket(db, { name: 'Travel', type: 'savings', createdAt: NOW });
    await expect(setPocketDueDate(db, travel.id, '2027-01-03')).rejects.toThrow(/CHECK/);
  });

  it('creates, renames and closes a pocket', async () => {
    const gift = await insertPocket(db, { name: 'Birthday', type: 'budget', createdAt: NOW });
    expect(gift).toMatchObject({
      name: 'Birthday',
      type: 'budget',
      closedAt: null,
      createdAt: NOW,
    });

    await renamePocket(db, gift.id, 'Birthday gift');
    await closePocket(db, gift.id, '2026-12-20T18:00:00.000Z');

    const pockets = await listPockets(db);
    expect(pockets.map((p) => p.name)).toEqual(['Fixed costs', 'Birthday gift']);
    expect(pockets[1].closedAt).toBe('2026-12-20T18:00:00.000Z');
  });
});

describe('fixed expenses', () => {
  it('creates, edits and cancels a fixed expense, keeping it for history', async () => {
    const rent = await insertFixedExpense(db, {
      name: 'Rent',
      amountCents: 70000,
      frequency: 'monthly',
      nextDate: '2026-12-05',
      paymentDay: 5,
      category: 'housing',
      active: true,
    });
    expect(rent).toMatchObject({ name: 'Rent', amountCents: 70000, active: true });

    await updateFixedExpense(db, rent.id, { ...rent, nextDate: '2027-01-05', active: false });

    expect(await listFixedExpenses(db)).toEqual([
      { ...rent, nextDate: '2027-01-05', active: false },
    ]);
    expect(await getFixedExpense(db, rent.id)).toEqual({
      ...rent,
      nextDate: '2027-01-05',
      active: false,
    });
    expect(await getFixedExpense(db, rent.id + 1)).toBeNull();
  });
});

describe('fixed payments', () => {
  async function addRent() {
    const rent = await insertFixedExpense(db, {
      name: 'Rent',
      amountCents: 70000,
      frequency: 'monthly',
      nextDate: '2026-12-31',
      paymentDay: 31,
      category: 'housing',
      active: true,
    });
    return {
      fixedExpenseId: rent.id,
      dueDate: '2026-12-31',
      date: '2026-12-31',
      plannedCents: 70000,
      amountCents: 70000,
      category: 'housing' as const,
      note: null,
    };
  }

  it('stores one, corrects it and links its movements', async () => {
    const input = await addRent();
    const saved = await insertFixedPayment(db, input);
    expect(saved).toEqual({ ...input, id: expect.any(Number) });

    const changes = {
      date: '2027-01-02',
      amountCents: 0,
      category: 'other' as const,
      note: 'Wrong',
    };
    await updateFixedPayment(db, saved.id, changes);
    expect(await getFixedPayment(db, saved.id)).toEqual({ ...saved, ...changes });
    expect(await listFixedPayments(db)).toEqual([{ ...saved, ...changes }]);
    expect(await getFixedPayment(db, saved.id + 1)).toBeNull();

    const part = await insertMovement(db, {
      date: '2026-12-31',
      kind: 'expense',
      amountCents: 70000,
      category: 'housing',
      fixedPaymentId: saved.id,
    });
    expect(part.fixedPaymentId).toBe(saved.id);
  });

  it('R17: rejects a second payment of the same cost with the same due date', async () => {
    const input = await addRent();
    await insertFixedPayment(db, input);

    await expect(insertFixedPayment(db, { ...input, date: '2027-01-02' })).rejects.toThrow(
      /UNIQUE/,
    );
    await insertFixedPayment(db, { ...input, dueDate: '2027-01-31' });
    expect(await listFixedPayments(db)).toHaveLength(2);
  });
});

describe('cycles', () => {
  async function openCycle() {
    const salary = await insertMovement(db, {
      date: '2026-11-25',
      kind: 'salary',
      amountCents: 200000,
    });
    const cycle = await insertCycle(db, {
      salaryMovementId: salary.id,
      startDate: '2026-11-25',
      savingsPercent: 20,
      goalCents: 40000,
      fixedReservedCents: 90000,
      savingsDone: false,
    });
    return { salary, cycle };
  }

  it('stores the snapshot of the day the salary arrives', async () => {
    const { salary, cycle } = await openCycle();

    expect(await getCycleBySalary(db, salary.id)).toEqual(cycle);
    expect(cycle).toMatchObject({
      goalCents: 40000,
      fixedReservedCents: 90000,
      savingsDone: false,
    });
  });

  it('updates the start and the goal (D2) and "Done for this cycle" (R11)', async () => {
    const { cycle } = await openCycle();

    await updateCycle(db, cycle.id, {
      startDate: '2026-11-24',
      goalCents: 50000,
      fixedReservedCents: 90000,
      savingsDone: true,
    });

    expect(await listCycles(db)).toEqual([
      { ...cycle, startDate: '2026-11-24', goalCents: 50000, savingsDone: true },
    ]);
  });

  it('allows only one cycle per salary', async () => {
    const { salary } = await openCycle();

    await expect(
      insertCycle(db, {
        salaryMovementId: salary.id,
        startDate: '2026-11-25',
        savingsPercent: 20,
        goalCents: 40000,
        fixedReservedCents: 90000,
        savingsDone: false,
      }),
    ).rejects.toThrow(/UNIQUE/);
  });

  it('D2: deleting the salary deletes its cycle and the movements the cycle created', async () => {
    const { salary, cycle } = await openCycle();
    const fixed = await getFixedPocket(db);
    // R4: reserving the fixed costs when the salary arrives.
    await insertMovement(db, {
      date: '2026-11-25',
      kind: 'transfer',
      amountCents: 90000,
      toPocketId: fixed.id,
      cycleId: cycle.id,
    });
    const coffee = await insertMovement(db, {
      date: '2026-11-26',
      kind: 'expense',
      amountCents: 300,
      category: 'eating_out',
    });

    await deleteMovement(db, salary.id);

    expect(await listCycles(db)).toEqual([]);
    expect(await listMovements(db)).toEqual([coffee]);
  });
});

describe('plan versions', () => {
  it('keeps every version of the savings percent (R19)', async () => {
    await insertPlanVersion(db, { savingsPercent: 20, createdAt: '2026-12-04T09:00:00.000Z' });
    await insertPlanVersion(db, { savingsPercent: 25, createdAt: '2026-12-10T09:00:00.000Z' });

    const versions = await listPlanVersions(db);
    expect(versions.map((v) => v.savingsPercent)).toEqual([20, 25]);
  });
});

describe('settings', () => {
  it('starts empty and saves the start date and the app lock', async () => {
    expect(await getSettings(db)).toEqual({ startDate: null, appLock: false, theme: 'auto' });

    await updateSettings(db, { startDate: '2026-12-04', appLock: true, theme: 'dark' });

    expect(await getSettings(db)).toEqual({
      startDate: '2026-12-04',
      appLock: true,
      theme: 'dark',
    });
  });
});

describe('deleteEverything', () => {
  it('leaves only what migration 1 creates, also with rows that refer to others', async () => {
    const fixed = await getFixedPocket(db);
    const settings = await getSettings(db);
    const pocket = await insertPocket(db, { name: 'Travel', type: 'savings', createdAt: NOW });
    const salary = await insertMovement(db, {
      date: '2026-12-01',
      kind: 'salary',
      amountCents: 200000,
    });
    await insertMovement(db, {
      date: '2026-12-02',
      kind: 'transfer',
      amountCents: 1000,
      toPocketId: pocket.id,
    });

    expect(salary.id).toBeGreaterThan(0);
    await deleteEverything(db);

    expect(await listMovements(db)).toEqual([]);
    expect(await listPockets(db)).toEqual([fixed]);
    expect(await getSettings(db)).toEqual(settings);
  });
});
