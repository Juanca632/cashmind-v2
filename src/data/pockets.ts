import type { IsoDate, IsoDateTime, Pocket } from '@/domain/types';

import type { Db } from './db';

export type PocketInput = Pick<Pocket, 'name' | 'type' | 'createdAt'>;

const SELECT = `
  SELECT id, name, type, closed_at AS closedAt, due_date AS dueDate, created_at AS createdAt
  FROM pockets`;

export async function insertPocket(db: Db, pocket: PocketInput): Promise<Pocket> {
  const { lastInsertRowId } = await db.runAsync(
    'INSERT INTO pockets (name, type, created_at) VALUES (?, ?, ?)',
    pocket.name,
    pocket.type,
    pocket.createdAt,
  );
  return (await getPocket(db, lastInsertRowId))!;
}

export function getPocket(db: Db, id: number): Promise<Pocket | null> {
  return db.getFirstAsync<Pocket>(`${SELECT} WHERE id = ?`, id);
}

/** All pockets, open and closed, in creation order. */
export function listPockets(db: Db): Promise<Pocket[]> {
  return db.getAllAsync<Pocket>(`${SELECT} ORDER BY id`);
}

/** The single "Fixed costs" pocket, created by migration 1 (R10). */
export async function getFixedPocket(db: Db): Promise<Pocket> {
  const pocket = await db.getFirstAsync<Pocket>(`${SELECT} WHERE type = 'fixed'`);
  if (!pocket) throw new Error('The "Fixed costs" pocket is missing: was the database migrated?');
  return pocket;
}

export async function renamePocket(db: Db, id: number, name: string): Promise<void> {
  await db.runAsync('UPDATE pockets SET name = ? WHERE id = ?', name, id);
}

/** R16: only a budget can have a date; `null` removes it. */
export async function setPocketDueDate(db: Db, id: number, dueDate: IsoDate | null): Promise<void> {
  await db.runAsync('UPDATE pockets SET due_date = ? WHERE id = ?', dueDate, id);
}

export async function closePocket(db: Db, id: number, closedAt: IsoDateTime): Promise<void> {
  await db.runAsync('UPDATE pockets SET closed_at = ? WHERE id = ?', closedAt, id);
}

export async function reopenPocket(db: Db, id: number): Promise<void> {
  await db.runAsync('UPDATE pockets SET closed_at = NULL WHERE id = ?', id);
}
