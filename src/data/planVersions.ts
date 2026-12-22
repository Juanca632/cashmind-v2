import type { PlanVersion } from '@/domain/types';

import type { Db } from './db';

export type PlanVersionInput = Omit<PlanVersion, 'id'>;

const SELECT =
  'SELECT id, savings_percent AS savingsPercent, created_at AS createdAt FROM plan_versions';

/** Plan versions are never edited: changing the % adds a new version (R19). */
export async function insertPlanVersion(db: Db, plan: PlanVersionInput): Promise<PlanVersion> {
  const { lastInsertRowId } = await db.runAsync(
    'INSERT INTO plan_versions (savings_percent, created_at) VALUES (?, ?)',
    plan.savingsPercent,
    plan.createdAt,
  );
  return (await db.getFirstAsync<PlanVersion>(`${SELECT} WHERE id = ?`, lastInsertRowId))!;
}

/** All versions, oldest first. By id: the phone's clock, and so `created_at`, can go back. */
export function listPlanVersions(db: Db): Promise<PlanVersion[]> {
  return db.getAllAsync<PlanVersion>(`${SELECT} ORDER BY id`);
}
