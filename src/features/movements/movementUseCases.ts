/**
 * What the movement screens can do. Each use case reads and writes through `data/`, asks
 * `domain/` for every money result, and calculates nothing itself.
 *
 * Only use cases open transactions, never repositories: expo-sqlite cannot nest them (the inner
 * one fails and rolls back the outer one).
 */
import { getCycleBySalary, insertCycle, listCycles, updateCycle } from '@/data/cycles';
import type { Db } from '@/data/db';
import {
  deleteMovement,
  getMovement,
  insertMovement,
  listMovements,
  updateMovement,
} from '@/data/movements';
import { listPlanVersions } from '@/data/planVersions';
import { getFixedPocket } from '@/data/pockets';
import { getSettings } from '@/data/settings';
import { totalBalance } from '@/domain/balances';
import { openCycle, recalculateGoal } from '@/domain/cycles';
import { EARLIEST_DATE } from '@/domain/dates';
import {
  balanceEffect,
  isInPreviousCycle,
  validateMovement,
  type RecordableKind,
} from '@/domain/movementRules';
import type { Category, IsoDate, Movement } from '@/domain/types';

import { today } from '../shared/today';

/** What can be edited: everything but the type (FR-009). */
export interface MovementChanges {
  amountCents: number;
  date: IsoDate;
  category: Category | null;
  note: string | null;
}

export interface NewMovement extends MovementChanges {
  kind: RecordableKind;
}

/** What the app must show before an edit or a deletion. */
export interface Preview {
  /** The old or the new date is in a previous cycle (R27). */
  previousCycle: boolean;
  /** How much the current balance changes (R27). */
  effectCents: number;
  /** A salary is being deleted, and its cycle with it (D2). */
  deletesCycle: boolean;
}

/** D1: until F6 sets a start date, every movement counts. */
async function balanceStart(db: Db): Promise<IsoDate> {
  return (await getSettings(db)).startDate ?? EARLIEST_DATE;
}

async function findMovement(db: Db, id: number): Promise<Movement> {
  const movement = await getMovement(db, id);
  if (!movement) throw new Error('This movement no longer exists.');
  return movement;
}

/** The form already shows these errors; this stops a screen bug from saving bad data. */
function assertValid(movement: Parameters<typeof validateMovement>[0]): void {
  const fields = Object.keys(validateMovement(movement, today()));
  if (fields.length > 0) throw new Error(`Invalid movement: ${fields.join(', ')}`);
}

function cleanNote(note: string | null): string | null {
  return note?.trim() || null;
}

/** The movements, most recent first, and the total balance (R1). */
export async function loadMovements(
  db: Db,
): Promise<{ movements: Movement[]; balanceCents: number }> {
  const movements = await listMovements(db);
  const balanceCents = totalBalance(movements, await balanceStart(db));
  return { movements: movements.reverse(), balanceCents };
}

/** Saves a movement. A salary also opens its cycle, in the same transaction (R12, FR-013). */
export async function recordMovement(db: Db, input: NewMovement): Promise<void> {
  assertValid(input);
  await db.withTransactionAsync(async () => {
    const movement = await insertMovement(db, { ...input, note: cleanNote(input.note) });
    if (movement.kind !== 'salary') return;

    const plan = (await listPlanVersions(db)).at(-1);
    const { cycle } = openCycle({
      salary: movement,
      savingsPercent: plan?.savingsPercent ?? 0,
      // F3 (#11) passes the real fixed costs and saves the reserve. Until then nothing is set aside.
      fixedExpenses: [],
      fixedPocketId: (await getFixedPocket(db)).id,
    });
    await insertCycle(db, cycle);
  });
}

/** What changes if the movement is edited, or deleted (`changes` = `null`). Writes nothing. */
export async function previewChange(
  db: Db,
  id: number,
  changes: MovementChanges | null,
): Promise<Preview> {
  const before = await findMovement(db, id);
  const after = changes && { ...before, ...changes };
  const cycles = await listCycles(db);
  // Moving a salary moves its cycle, so the new date is compared with the cycles as they will be.
  const cyclesAfter = cycles.map((cycle) =>
    after && cycle.salaryMovementId === id ? { ...cycle, startDate: after.date } : cycle,
  );
  return {
    previousCycle:
      isInPreviousCycle(before.date, cycles) ||
      (after !== null && isInPreviousCycle(after.date, cyclesAfter)),
    effectCents: balanceEffect(before, after, await balanceStart(db)),
    deletesCycle: after === null && cycles.some((cycle) => cycle.salaryMovementId === id),
  };
}

/** Saves an edit. A salary also updates its cycle, in the same transaction (D2, FR-013). */
export async function editMovement(db: Db, id: number, changes: MovementChanges): Promise<void> {
  const before = await findMovement(db, id);
  const after: Movement = { ...before, ...changes, note: cleanNote(changes.note) };
  assertValid(after);
  await db.withTransactionAsync(async () => {
    await updateMovement(db, id, after);
    const cycle = await getCycleBySalary(db, id);
    if (!cycle) return;
    await updateCycle(db, cycle.id, {
      ...cycle,
      startDate: after.date,
      goalCents: recalculateGoal(cycle, after.amountCents),
    });
  });
}

/** Deletes a movement. The database deletes a salary's cycle with it (D2). */
export async function removeMovement(db: Db, id: number): Promise<void> {
  await deleteMovement(db, id);
}
