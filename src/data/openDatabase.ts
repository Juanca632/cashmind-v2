import { openDatabaseAsync, type SQLiteDatabase } from 'expo-sqlite';

import type { Db } from './db';
import { migrate } from './migrations';

// Fails to compile if expo-sqlite stops matching the interface the repositories use.
const _expoSqliteMatchesDb: Db = {} as SQLiteDatabase;
void _expoSqliteMatchesDb;

export const DATABASE_NAME = 'cashmind.db';

/** Opens the app database, turns on foreign keys and applies pending migrations. */
export async function openDatabase(): Promise<Db> {
  const db = await openDatabaseAsync(DATABASE_NAME);
  // Foreign keys are off by default in SQLite and must be enabled on every connection.
  await db.execAsync('PRAGMA foreign_keys = ON');
  await migrate(db);
  return db;
}
