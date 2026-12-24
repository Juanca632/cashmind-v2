/** Test-only helpers for a day that the test chooses and for the state of the database. */
import { listCycles } from '@/data/cycles';
import type { Db } from '@/data/db';
import { listFixedExpenses } from '@/data/fixedExpenses';
import { listFixedPayments } from '@/data/fixedPayments';
import { listMovements } from '@/data/movements';
import { getFixedPocket, listPockets } from '@/data/pockets';
import { getSettings, updateSettings } from '@/data/settings';
import { createMigratedDb } from '@/data/testing/nodeDb';
import { freeBalance, pocketBalance, totalBalance } from '@/domain/balances';
import { EARLIEST_DATE } from '@/domain/dates';

/** Fakes only the date: the database still needs the real timers. */
export function setToday(date: string): void {
  jest.useFakeTimers({
    now: new Date(`${date}T12:00:00`),
    doNotFake: [
      'hrtime',
      'nextTick',
      'performance',
      'queueMicrotask',
      'setImmediate',
      'clearImmediate',
      'setInterval',
      'clearInterval',
      'setTimeout',
      'clearTimeout',
    ],
  });
}

/** The balances, after checking the golden rule (R9) and that no pocket is negative. */
export async function balances(db: Db) {
  const movements = await listMovements(db);
  const total = totalBalance(movements, EARLIEST_DATE);
  const free = freeBalance(movements, EARLIEST_DATE);
  const setAside = pocketBalance(movements, (await getFixedPocket(db)).id, EARLIEST_DATE);
  let saved = 0;
  for (const { id, name, type } of await listPockets(db)) {
    const held = pocketBalance(movements, id, EARLIEST_DATE);
    if (held < 0) throw new Error(`The pocket ${name} is negative: ${held}`);
    if (type !== 'fixed') saved += held;
  }
  if (total !== free + setAside + saved) {
    throw new Error(`R9: ${total} ≠ ${free} + ${setAside} + ${saved}`);
  }
  return { total, free, setAside };
}

/** Everything stored, to check that nothing changed. */
export const snapshot = async (db: Db) => ({
  movements: await listMovements(db),
  cycles: await listCycles(db),
  payments: await listFixedPayments(db),
  fixedExpenses: await listFixedExpenses(db),
});

/** A database after the setup, with nothing in it. The start date is before every test's dates. */
export async function createStartedDb(startDate = '2020-01-01'): Promise<Db> {
  const db = await createMigratedDb();
  await updateSettings(db, { ...(await getSettings(db)), startDate });
  return db;
}
