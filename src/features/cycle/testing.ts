/** Test-only helpers for a day that the test chooses and for the state of the database. */
import { listCycles } from '@/data/cycles';
import type { Db } from '@/data/db';
import { listFixedExpenses } from '@/data/fixedExpenses';
import { listFixedPayments } from '@/data/fixedPayments';
import { listMovements } from '@/data/movements';
import { getFixedPocket } from '@/data/pockets';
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

/** The balances, after checking the golden rule (R9) and that the pocket is not negative. */
export async function balances(db: Db) {
  const movements = await listMovements(db);
  const total = totalBalance(movements, EARLIEST_DATE);
  const free = freeBalance(movements, EARLIEST_DATE);
  const setAside = pocketBalance(movements, (await getFixedPocket(db)).id, EARLIEST_DATE);
  if (total !== free + setAside) throw new Error(`R9: ${total} ≠ ${free} + ${setAside}`);
  if (setAside < 0) throw new Error(`The pocket is negative: ${setAside}`);
  return { total, free, setAside };
}

/** Everything stored, to check that nothing changed. */
export const snapshot = async (db: Db) => ({
  movements: await listMovements(db),
  cycles: await listCycles(db),
  payments: await listFixedPayments(db),
  fixedExpenses: await listFixedExpenses(db),
});
