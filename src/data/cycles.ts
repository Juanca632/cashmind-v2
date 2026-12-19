import type { Cycle } from '@/domain/types';

import type { Db } from './db';

export type CycleInput = Omit<Cycle, 'id'>;
/** What can change after a cycle opens: its start and goal when the salary is edited (D2) and "Done" (R11). */
export type CycleChanges = Pick<
  Cycle,
  'startDate' | 'goalCents' | 'fixedReservedCents' | 'savingsDone'
>;

type Row = Omit<Cycle, 'savingsDone'> & { savingsDone: number };

const SELECT = `
  SELECT id, salary_movement_id AS salaryMovementId, start_date AS startDate,
         savings_percent AS savingsPercent, goal_cents AS goalCents,
         fixed_reserved_cents AS fixedReservedCents, savings_done AS savingsDone
  FROM cycles`;

const toCycle = ({ savingsDone, ...rest }: Row): Cycle => ({
  ...rest,
  savingsDone: savingsDone === 1,
});

export async function insertCycle(db: Db, cycle: CycleInput): Promise<Cycle> {
  const { lastInsertRowId } = await db.runAsync(
    `INSERT INTO cycles (salary_movement_id, start_date, savings_percent, goal_cents,
                         fixed_reserved_cents, savings_done)
     VALUES (?, ?, ?, ?, ?, ?)`,
    cycle.salaryMovementId,
    cycle.startDate,
    cycle.savingsPercent,
    cycle.goalCents,
    cycle.fixedReservedCents,
    cycle.savingsDone ? 1 : 0,
  );
  return toCycle((await db.getFirstAsync<Row>(`${SELECT} WHERE id = ?`, lastInsertRowId))!);
}

export async function updateCycle(db: Db, id: number, changes: CycleChanges): Promise<void> {
  await db.runAsync(
    `UPDATE cycles
     SET start_date = ?, goal_cents = ?, fixed_reserved_cents = ?, savings_done = ?
     WHERE id = ?`,
    changes.startDate,
    changes.goalCents,
    changes.fixedReservedCents,
    changes.savingsDone ? 1 : 0,
    id,
  );
}

export async function getCycleBySalary(db: Db, salaryMovementId: number): Promise<Cycle | null> {
  const row = await db.getFirstAsync<Row>(
    `${SELECT} WHERE salary_movement_id = ?`,
    salaryMovementId,
  );
  return row && toCycle(row);
}

/** All cycles, oldest first. */
export async function listCycles(db: Db): Promise<Cycle[]> {
  const rows = await db.getAllAsync<Row>(`${SELECT} ORDER BY start_date, id`);
  return rows.map(toCycle);
}
