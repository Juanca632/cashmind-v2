import type { Db } from './db';

/**
 * Deletes every row, except the "Fixed costs" pocket and the settings, which migration 1 creates.
 * The use case that calls it opens the transaction.
 */
export async function deleteEverything(db: Db): Promise<void> {
  // What refers to other rows goes first.
  await db.runAsync('DELETE FROM movements');
  await db.runAsync('DELETE FROM cycles');
  await db.runAsync('DELETE FROM fixed_payments');
  await db.runAsync('DELETE FROM fixed_expenses');
  await db.runAsync('DELETE FROM plan_versions');
  await db.runAsync("DELETE FROM pockets WHERE type <> 'fixed'");
}
