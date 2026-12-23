import type { Db } from './db';

/** The last transaction of each database, to wait for it. */
const queues = new WeakMap<Db, Promise<unknown>>();

/**
 * Runs `task` in a transaction, after the ones already asked for: automatic payments can start
 * while a form is saving, and expo-sqlite fails if two transactions overlap.
 *
 * Only use cases call it, and **never inside another one**: it would wait for itself forever.
 */
export function inTransaction<T>(db: Db, task: () => Promise<T>): Promise<T> {
  const run = async (): Promise<T> => {
    let result: T | undefined;
    await db.withTransactionAsync(async () => {
      result = await task();
    });
    return result as T;
  };
  const previous = queues.get(db) ?? Promise.resolve();
  // A failed transaction does not stop the next one.
  const current = previous.then(run, run);
  queues.set(db, current);
  return current;
}
