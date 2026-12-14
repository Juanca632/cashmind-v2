/**
 * The only database API the repositories use: a subset of expo-sqlite's `SQLiteDatabase`.
 *
 * Repositories depend on this interface, not on expo-sqlite, so the integration tests can
 * run them against real SQLite in Node (`testing/nodeDb.ts`). `openDatabase.ts` checks at
 * compile time that expo-sqlite still matches it.
 */

export type BindValue = string | number | null;

export interface RunResult {
  lastInsertRowId: number;
  changes: number;
}

export interface Db {
  /** Runs one or more statements without parameters (migrations, pragmas). */
  execAsync(sql: string): Promise<void>;
  runAsync(sql: string, ...params: BindValue[]): Promise<RunResult>;
  getFirstAsync<T>(sql: string, ...params: BindValue[]): Promise<T | null>;
  getAllAsync<T>(sql: string, ...params: BindValue[]): Promise<T[]>;
  withTransactionAsync(task: () => Promise<void>): Promise<void>;
}
