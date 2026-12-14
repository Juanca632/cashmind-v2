/// <reference types="node" />
/**
 * Test-only `Db` backed by Node's built-in SQLite (`node:sqlite`, Node 22.5+).
 * expo-sqlite is a native module and cannot run under Jest, so the repositories are
 * tested against real SQLite through this adapter instead of a mock.
 *
 * Test files that use it need the `@jest-environment node` docblock.
 */
import { DatabaseSync } from 'node:sqlite';

import type { BindValue, Db } from '../db';
import { migrate } from '../migrations';

export function createNodeDb(): Db {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec('PRAGMA foreign_keys = ON');

  return {
    async execAsync(sql) {
      sqlite.exec(sql);
    },
    async runAsync(sql, ...params: BindValue[]) {
      const result = sqlite.prepare(sql).run(...params);
      return {
        lastInsertRowId: Number(result.lastInsertRowid),
        changes: Number(result.changes),
      };
    },
    async getFirstAsync<T>(sql: string, ...params: BindValue[]) {
      return (sqlite.prepare(sql).get(...params) as T | undefined) ?? null;
    },
    async getAllAsync<T>(sql: string, ...params: BindValue[]) {
      return sqlite.prepare(sql).all(...params) as T[];
    },
    async withTransactionAsync(task) {
      sqlite.exec('BEGIN');
      try {
        await task();
        sqlite.exec('COMMIT');
      } catch (error) {
        sqlite.exec('ROLLBACK');
        throw error;
      }
    },
  };
}

/** A fresh in-memory database with every migration applied. */
export async function createMigratedDb(): Promise<Db> {
  const db = createNodeDb();
  await migrate(db);
  return db;
}
