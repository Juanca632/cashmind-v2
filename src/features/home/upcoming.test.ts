/**
 * @jest-environment node
 *
 * SC-003 of F10: what the first screen announces is what the app pays, on real SQLite.
 */
import type { Db } from '@/data/db';
import { listFixedPayments } from '@/data/fixedPayments';
import { addDays } from '@/domain/dates';
import { CATEGORIES, FREQUENCIES } from '@/domain/types';

import { payDueFixedCosts, removePayment } from '../cycle/cycleUseCases';
import { createStartedDb, setToday } from '../cycle/testing';
import { addFixedCost, editFixedCost } from '../plan/planUseCases';
import { loadHome } from './homeUseCases';

afterEach(() => jest.useRealTimers());

function rng(seed: number) {
  let state = seed;
  return (below: number) => {
    state = (Math.imul(state, 1103515245) + 12345) & 0x7fffffff;
    return (state >>> 8) % below;
  };
}

it('SC-003: every payment recorded was announced the day before, and the other way round', async () => {
  let recorded = 0;
  for (let seed = 1; seed <= 10; seed++) {
    const random = rng(seed);
    const db = await createStartedDb();
    let day = '2026-12-30';
    setToday(day);
    for (let i = 0; i < 4; i++) {
      await addFixedCost(db, {
        name: `Cost ${i}`,
        amountCents: 1 + random(90000),
        frequency: FREQUENCIES[random(2)],
        nextDate: addDays(day, 1 + random(32)),
        category: CATEGORIES[random(CATEGORIES.length)],
      });
    }
    for (let step = 0; step < 70; step++) {
      const announced = (await loadHome(db)).upcoming;
      day = addDays(day, 1);
      const before = (await listFixedPayments(db)).length;
      setToday(day);
      await payDueFixedCosts(db, day);
      const paid = (await listFixedPayments(db)).slice(before);
      recorded += paid.length;
      expect({
        seed,
        day,
        paid: paid.map((p) => [p.fixedExpenseId, p.amountCents]).sort(),
      }).toEqual({
        seed,
        day,
        paid: announced
          .filter(({ date }) => date === day)
          .map((p) => [p.id, p.amountCents])
          .sort(),
      });
    }
  }
  expect(recorded).toBeGreaterThan(60);
});

it('R17: a next date moved back to a payment already deleted announces only the next one', async () => {
  setToday('2027-01-04');
  const db: Db = await createStartedDb();
  const phone = {
    name: 'Phone',
    amountCents: 20000,
    frequency: 'every_4_weeks',
    nextDate: '2027-01-05',
    category: 'housing',
  } as const;
  await addFixedCost(db, phone);
  setToday('2027-01-05');
  await payDueFixedCosts(db, '2027-01-05');
  const [payment] = await listFixedPayments(db);
  await removePayment(db, payment.id);

  // The clock of the phone goes back, so that the date can be ahead again.
  setToday('2027-01-01');
  await editFixedCost(db, payment.fixedExpenseId, phone, '2027-02-02');
  expect((await loadHome(db)).upcoming).toEqual([]);
  setToday('2027-01-20');
  expect((await loadHome(db)).upcoming).toMatchObject([{ date: '2027-02-02' }]);
});
