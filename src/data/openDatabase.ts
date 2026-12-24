import type { SQLiteDatabase } from 'expo-sqlite';

import type { Db } from './db';
import { migrate } from './migrations';

// Fails to compile if expo-sqlite stops matching the interface the repositories use.
const _expoSqliteMatchesDb: Db = {} as SQLiteDatabase;
void _expoSqliteMatchesDb;

/**
 * Not `cashmind.db`: CashMind v1 uses that name, and Expo Go can keep the files of every project
 * in the same folder, so v2 would open v1's database.
 *
 * `EXPO_PUBLIC_DATABASE_NAME` opens another one, so that the app can be checked with prepared
 * data without touching the developer's (see `.claude/agents/ui-verifier.md`).
 */
export const DATABASE_NAME = process.env.EXPO_PUBLIC_DATABASE_NAME ?? 'cashmind-v2.db';

/**
 * Prepares the database just opened by `SQLiteProvider` (its `onInit`): turns on foreign keys
 * and applies pending migrations.
 */
export async function initDatabase(db: Db): Promise<void> {
  // Foreign keys are off by default in SQLite and must be enabled on every connection.
  // The pragma does nothing inside a transaction, so it runs before the migrations.
  await db.execAsync('PRAGMA foreign_keys = ON');
  await migrate(db);
}
