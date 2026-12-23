/**
 * @jest-environment node
 */
import type { Db } from '@/data/db';
import { listFixedExpenses, updateFixedExpense } from '@/data/fixedExpenses';
import { listFixedPayments } from '@/data/fixedPayments';
import { listMovements } from '@/data/movements';
import { insertPlanVersion } from '@/data/planVersions';
import { createMigratedDb } from '@/data/testing/nodeDb';
import { addDays } from '@/domain/dates';

import { recordMovement } from '../movements/movementUseCases';
import { addFixedCost, type FixedCostInput } from '../plan/planUseCases';
import {
  editPayment,
  findPayment,
  payDueFixedCosts,
  previewPayment,
  removePayment,
} from './cycleUseCases';
import { balances, setToday, snapshot } from './testing';

let db: Db;
beforeEach(async () => {
  db = await createMigratedDb();
  setToday('2025-12-01');
});
afterEach(() => jest.useRealTimers());

const RENT: FixedCostInput = {
  name: 'Rent',
  amountCents: 70000,
  frequency: 'monthly',
  nextDate: '2026-01-05',
  category: 'housing',
};
const PHONE: FixedCostInput = {
  ...RENT,
  name: 'Phone',
  amountCents: 20000,
  nextDate: '2026-01-12',
};
const GYM: FixedCostInput = {
  ...RENT,
  name: 'Gym',
  amountCents: 3000,
  frequency: 'every_4_weeks',
  category: 'health',
};

const salary = (amountCents = 200000, date = '2025-12-01') =>
  recordMovement(db, { kind: 'salary', amountCents, date, category: null, note: null });

/** Opens the app on a day. */
async function openOn(date: string): Promise<number> {
  setToday(date);
  return payDueFixedCosts(db, date);
}

const payments = async () =>
  (await listFixedPayments(db)).map((p) => `${p.dueDate} ${p.amountCents}`);

describe('paying what is due', () => {
  it('R5, R17: 900 € set aside, rent on 5 Jan, opened on 7 Jan', async () => {
    await addFixedCost(db, RENT);
    await addFixedCost(db, PHONE);
    await salary();
    expect(await openOn('2026-01-04')).toBe(0);
    expect(await balances(db)).toEqual({ total: 200000, free: 110000, setAside: 90000 });

    expect(await openOn('2026-01-07')).toBe(1);
    expect(await payments()).toEqual(['2026-01-05 70000']);
    // "Can spend" does not change: the money was already set aside.
    expect(await balances(db)).toEqual({ total: 130000, free: 110000, setAside: 20000 });
    expect((await listFixedExpenses(db)).map((f) => f.nextDate)).toEqual([
      '2026-01-12',
      '2026-02-05',
    ]);
    expect((await listMovements(db)).at(-1)).toMatchObject({
      date: '2026-01-05',
      kind: 'expense',
      category: 'housing',
    });
  });

  it('SC-001: opening 100 times the same day, even at the same time, pays once', async () => {
    await addFixedCost(db, RENT);
    await salary();
    setToday('2026-01-05');
    await Promise.all([1, 2, 3].map(() => payDueFixedCosts(db, '2026-01-05')));
    const stored = await snapshot(db);
    expect(stored.payments).toHaveLength(1);

    for (let i = 0; i < 100; i++) expect(await payDueFixedCosts(db, '2026-01-05')).toBe(0);
    expect(await snapshot(db)).toEqual(stored);
  });

  it('a next date moved back does not pay again, and moves forward', async () => {
    await addFixedCost(db, RENT);
    await openOn('2026-02-06');
    const [rent] = await listFixedExpenses(db);
    await updateFixedExpense(db, rent.id, { ...rent, nextDate: '2026-01-05' });

    expect(await openOn('2026-02-07')).toBe(0);
    expect((await listFixedExpenses(db))[0].nextDate).toBe('2026-03-05');
    expect(await payments()).toHaveLength(2);
  });

  it('R17: the gym falls twice in the cycle: the second payment comes from the free balance', async () => {
    await addFixedCost(db, { ...GYM, nextDate: '2025-12-02' });
    await salary();
    await openOn('2025-12-30');

    expect(await payments()).toEqual(['2025-12-02 3000', '2025-12-30 3000']);
    expect(await balances(db)).toEqual({ total: 194000, free: 194000, setAside: 0 });
  });

  it('before the first salary, a payment comes from the free balance', async () => {
    await addFixedCost(db, RENT);
    await openOn('2026-01-05');

    expect(await balances(db)).toEqual({ total: -70000, free: -70000, setAside: 0 });
  });

  it('records three months at once, each payment on its date, and keeps the 31st', async () => {
    await addFixedCost(db, { ...RENT, nextDate: '2026-01-31' });
    await addFixedCost(db, PHONE);
    await openOn('2026-03-31');

    expect(await payments()).toEqual([
      '2026-01-12 20000',
      '2026-01-31 70000',
      '2026-02-12 20000',
      '2026-02-28 70000',
      '2026-03-12 20000',
      '2026-03-31 70000',
    ]);
  });

  it('a payment and its next date are saved together or not at all', async () => {
    await addFixedCost(db, RENT);
    await addFixedCost(db, PHONE);
    const stored = await snapshot(db);
    // Fails on the second fixed cost, when the first one is already written.
    let updates = 0;
    const runAsync = db.runAsync.bind(db);
    db.runAsync = (sql, ...params) => {
      if (sql.includes('UPDATE fixed_expenses') && ++updates === 2) throw new Error('off');
      return runAsync(sql, ...params);
    };
    await expect(openOn('2026-01-20')).rejects.toThrow('off');
    db.runAsync = runAsync;
    expect(await snapshot(db)).toEqual(stored);

    expect(await openOn('2026-01-20')).toBe(2);
  });
});

describe('correcting a payment', () => {
  /** Electricity of 60 € and phone of 200 €, set aside; electricity already paid. */
  async function electricity() {
    await addFixedCost(db, { ...RENT, name: 'Electricity', amountCents: 6000 });
    await addFixedCost(db, PHONE);
    await salary();
    await openOn('2026-01-06');
    const [payment] = await listFixedPayments(db);
    return (await findPayment(db, payment.id))!;
  }

  it('R17: 60 € → 72 € → 50 €: only the free balance follows, and the plan stays', async () => {
    const payment = await electricity();
    expect(payment.name).toBe('Electricity');
    const plan = await listFixedExpenses(db);
    expect(await balances(db)).toEqual({ total: 194000, free: 174000, setAside: 20000 });

    await editPayment(db, payment.id, { ...payment, amountCents: 7200 });
    expect(await balances(db)).toEqual({ total: 192800, free: 172800, setAside: 20000 });

    await editPayment(db, payment.id, { ...payment, amountCents: 5000 });
    expect(await balances(db)).toEqual({ total: 195000, free: 175000, setAside: 20000 });
    expect(await listFixedExpenses(db)).toEqual(plan);
  });

  it('a deleted payment gives its money back and is not recorded again', async () => {
    const payment = await electricity();
    await removePayment(db, payment.id);

    expect(await balances(db)).toEqual({ total: 200000, free: 180000, setAside: 20000 });
    expect(await openOn('2026-01-07')).toBe(0);
    expect(await findPayment(db, payment.id)).toBeNull();
    await expect(editPayment(db, payment.id, payment)).rejects.toThrow('no longer exists');
    await expect(removePayment(db, payment.id)).rejects.toThrow('no longer exists');
  });

  it('changes the date, the category and the note on every part', async () => {
    const payment = await electricity();
    await editPayment(db, payment.id, {
      amountCents: 7200,
      date: '2026-01-03',
      category: 'other',
      note: '  Winter ',
    });

    const parts = (await listMovements(db)).filter((m) => m.fixedPaymentId === payment.id);
    expect(parts.map((m) => [m.amountCents, m.date, m.category, m.note])).toEqual([
      [6000, '2026-01-03', 'other', 'Winter'],
      [1200, '2026-01-03', 'other', 'Winter'],
    ]);
    // The next payment does not move.
    expect((await listFixedExpenses(db)).map((f) => f.nextDate)).toContain('2026-02-05');
  });

  it('R28 and amounts: an invalid edit changes nothing', async () => {
    const payment = await electricity();
    const stored = await snapshot(db);

    for (const wrong of [{ date: '2026-01-07' }, { amountCents: 0 }, { amountCents: 1.5 }]) {
      await expect(editPayment(db, payment.id, { ...payment, ...wrong })).rejects.toThrow(
        'Invalid payment',
      );
    }
    expect(await snapshot(db)).toEqual(stored);
  });

  it('R27: previews the effect on the balance and writes nothing', async () => {
    const payment = await electricity();
    expect(await previewPayment(db, payment.id, { ...payment, amountCents: 5000 })).toEqual({
      previousCycle: false,
      effectCents: 1000,
      deletesCycle: false,
    });

    await salary(200000, '2026-01-06');
    const stored = await snapshot(db);
    expect(await previewPayment(db, payment.id, null)).toMatchObject({
      previousCycle: true,
      effectCents: 6000,
    });
    // From the current cycle to the previous one.
    expect(await previewPayment(db, payment.id, { ...payment, date: '2026-01-06' })).toMatchObject({
      previousCycle: true,
      effectCents: 0,
    });
    expect(await snapshot(db)).toEqual(stored);
  });
});

describe('SC-004', () => {
  it('records years of payments quickly', async () => {
    await insertPlanVersion(db, { savingsPercent: 20, createdAt: '2025-12-01T09:00:00.000Z' });
    for (let i = 0; i < 10; i++)
      await addFixedCost(db, { ...GYM, nextDate: addDays('2026-01-01', i) });
    await salary();
    const start = performance.now();
    expect(await openOn('2028-01-01')).toBeGreaterThan(250);
    expect(performance.now() - start).toBeLessThan(2000);
    await balances(db);
  });
});
