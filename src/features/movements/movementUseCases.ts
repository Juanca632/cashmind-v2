/**
 * What the movement screens can do. Each use case reads and writes through `data/`, asks
 * `domain/` for every money result, and calculates nothing itself.
 *
 * Only use cases open transactions, never repositories: expo-sqlite cannot nest them (the inner
 * one fails and rolls back the outer one).
 */
import { getCycleBySalary, insertCycle, listCycles, updateCycle } from '@/data/cycles';
import type { Db } from '@/data/db';
import { listFixedExpenses } from '@/data/fixedExpenses';
import { listFixedPayments } from '@/data/fixedPayments';
import {
  deleteMovement,
  getMovement,
  insertMovement,
  listMovements,
  updateMovement,
} from '@/data/movements';
import { listPlanVersions } from '@/data/planVersions';
import { getFixedPocket, getPocket, listPockets } from '@/data/pockets';
import { getSettings } from '@/data/settings';
import { inTransaction } from '@/data/transaction';
import { openCycle, recalculateGoal } from '@/domain/cycles';
import { EARLIEST_DATE } from '@/domain/dates';
import { isReserve } from '@/domain/fixedPayments';
import { movementRows, rowsByDay, type DayRows, type ListRow } from '@/domain/movementList';
import {
  balanceEffect,
  isInPreviousCycle,
  previousCycle,
  validateMovement,
  type RecordableKind,
} from '@/domain/movementRules';
import { checkChange, freeEffect, payingPockets, type ChangeProblem } from '@/domain/savings';
import type { Category, IsoDate, Movement, MovementDraft, Pocket } from '@/domain/types';

import { settle } from '../cycle/cycleUseCases';
import type { Preview } from '../shared/preview';
import { today } from '../shared/today';

/** What can be edited: everything but the type (FR-009). */
export interface MovementChanges {
  amountCents: number;
  date: IsoDate;
  category: Category | null;
  note: string | null;
  /** R26: the savings pocket that pays an expense; `null` = free balance. Left out = unchanged. */
  fromPocketId?: number | null;
}

export interface NewMovement extends MovementChanges {
  kind: RecordableKind;
}

/** The rows of a list and the names they show. */
export interface RowsData {
  /** Most recent first. */
  rows: ListRow[];
  /** The name of each fixed cost, by id. */
  names: Map<number, string>;
  /** Each pocket, by id. */
  pockets: Map<number, Pocket>;
}

export interface ChangePreview extends Preview {
  /** Why it cannot be saved, or `null` if it can (R10, R11, R26). */
  problem: ChangeProblem | null;
}

/** D1: until F6 sets a start date, every movement counts. */
export async function balanceStart(db: Db): Promise<IsoDate> {
  return (await getSettings(db)).startDate ?? EARLIEST_DATE;
}

async function findMovement(db: Db, id: number): Promise<Movement> {
  const movement = await getMovement(db, id);
  if (!movement) throw new Error('This movement no longer exists.');
  return movement;
}

/** The form already shows these errors; this stops a screen bug from saving bad data. */
export async function assertValid(
  db: Db,
  movement: Parameters<typeof validateMovement>[0],
): Promise<void> {
  const fields = Object.keys(validateMovement(movement, today(), await balanceStart(db)));
  if (fields.length > 0) throw new Error(`Invalid movement: ${fields.join(', ')}`);
}

/** R26: only an expense can be paid from a pocket, and only from one for savings. */
async function assertPaidFrom(db: Db, { kind, fromPocketId }: Movement): Promise<void> {
  if (kind === 'transfer' || fromPocketId === null) return;
  const pocket = await getPocket(db, fromPocketId);
  if (kind !== 'expense' || !pocket || payingPockets([pocket], fromPocketId).length === 0) {
    throw new Error('This movement cannot be paid from that pocket.');
  }
}

/** Why a change cannot be saved (R10, R11, R26, D3). `before` = `null` for a new movement. */
export async function findProblem(
  db: Db,
  after: MovementDraft | null,
  before: Movement | null = null,
): Promise<ChangeProblem | null> {
  const [movements, pockets] = [await listMovements(db), await listPockets(db)];
  return checkChange({ before, after }, movements, pockets, await balanceStart(db));
}

/** The forms already show the problem; this stops a screen bug from saving it. */
export async function assertNoProblem(
  db: Db,
  after: MovementDraft | null,
  before: Movement | null = null,
): Promise<void> {
  const problem = await findProblem(db, after, before);
  if (problem) throw new Error(`This change cannot be saved: ${problem.type}`);
}

/** A movement recorded by hand, before it is saved. */
export function newDraft({ fromPocketId = null, note, ...fields }: NewMovement): MovementDraft {
  return {
    ...fields,
    note: cleanNote(note),
    fromPocketId,
    toPocketId: null,
    fixedExpenseId: null,
    fixedPaymentId: null,
    budgetId: null,
  };
}

export function cleanNote(note: string | null): string | null {
  return note?.trim() || null;
}

/**
 * FR-013: the movements of a payment follow the payment, and the money set aside follows its
 * salary. Everything of a budget is changed from the budget (R16). The list never opens them in
 * the form.
 */
async function assertEditable(db: Db, movement: Movement): Promise<void> {
  const { kind, fixedPaymentId, cycleId, budgetId, fromPocketId, toPocketId } = movement;
  if (kind === 'opening') {
    throw new Error('An opening balance is changed with the others, in its own form.');
  }
  if (fixedPaymentId !== null || cycleId !== null) {
    throw new Error('An automatic movement cannot be changed on its own.');
  }
  const pocketId = fromPocketId ?? toPocketId;
  const pocket = pocketId === null ? null : await getPocket(db, pocketId);
  if (budgetId !== null || pocket?.type === 'budget') {
    throw new Error('A movement of a budget is changed from the budget.');
  }
}

/** Every movement, as the lists show them. */
export async function loadMovements(db: Db): Promise<RowsData> {
  return {
    rows: movementRows(await listMovements(db), await listFixedPayments(db)),
    names: new Map((await listFixedExpenses(db)).map(({ id, name }) => [id, name])),
    pockets: new Map((await listPockets(db)).map((pocket) => [pocket.id, pocket])),
  };
}

export interface MovementDays extends RowsData {
  /** The same rows, by day. */
  days: DayRows[];
  /** The day of the phone when they were read. */
  today: IsoDate;
}

/** Every movement, by day, for the full list. */
export async function loadMovementDays(db: Db): Promise<MovementDays> {
  const data = await loadMovements(db);
  return { ...data, days: rowsByDay(data.rows), today: today() };
}

/**
 * Saves a movement. A salary also opens its cycle and sets aside the fixed costs, in the same
 * transaction (R4, R12). `salaryCoversFixedCosts` is `false` only for a salary below them (R24).
 */
export async function recordMovement(
  db: Db,
  input: NewMovement,
): Promise<{ salaryCoversFixedCosts: boolean }> {
  return inTransaction(db, async () => {
    await assertValid(db, input);
    const draft = newDraft(input);
    await assertNoProblem(db, draft);
    const movement = await insertMovement(db, draft);
    await assertPaidFrom(db, movement);
    if (movement.kind !== 'salary') return { salaryCoversFixedCosts: true };

    const plan = (await listPlanVersions(db)).at(-1);
    const { cycle, reserves, salaryCoversFixedCosts } = openCycle({
      salary: movement,
      savingsPercent: plan?.savingsPercent ?? 0,
      fixedExpenses: await listFixedExpenses(db),
      fixedPocketId: (await getFixedPocket(db)).id,
    });
    const { id: cycleId } = await insertCycle(db, cycle);
    for (const reserve of reserves) await insertMovement(db, { ...reserve, cycleId });
    // Recorded late: the payments made since then take their money from here (D2).
    await settle(db);
    return { salaryCoversFixedCosts };
  });
}

/** What changes if the movement is edited, or deleted (`changes` = `null`). Writes nothing. */
export async function previewChange(
  db: Db,
  id: number,
  changes: MovementChanges | null,
): Promise<ChangePreview> {
  const before = await findMovement(db, id);
  const after = changes && { ...before, ...changes };
  const startDate = await balanceStart(db);
  const cycles = await listCycles(db);
  // Moving a salary moves its cycle, so the new date is compared with the cycles as they will be.
  const cyclesAfter = cycles.map((cycle) =>
    after && cycle.salaryMovementId === id ? { ...cycle, startDate: after.date } : cycle,
  );
  return {
    previousCycle:
      isInPreviousCycle(before.date, cycles) ||
      (after !== null && isInPreviousCycle(after.date, cyclesAfter)),
    effectCents: balanceEffect(before, after, startDate),
    freeEffectCents: freeEffect({ before, after }, startDate),
    deletesCycle: after === null && cycles.some((cycle) => cycle.salaryMovementId === id),
    problem: await findProblem(db, after, before),
  };
}

/** Saves an edit. A salary also updates its cycle and what it set aside (D2, FR-011). */
export async function editMovement(db: Db, id: number, changes: MovementChanges): Promise<void> {
  await inTransaction(db, async () => {
    const before = await findMovement(db, id);
    await assertEditable(db, before);
    const after: Movement = { ...before, ...changes, note: cleanNote(changes.note) };
    await assertValid(db, after);
    await assertPaidFrom(db, after);
    await assertNoProblem(db, after, before);
    await updateMovement(db, id, after);

    const cycle = await getCycleBySalary(db, id);
    if (!cycle) return;
    await updateCycle(db, cycle.id, {
      ...cycle,
      startDate: after.date,
      goalCents: recalculateGoal(cycle, after.amountCents),
    });
    for (const movement of await listMovements(db)) {
      if (movement.cycleId === cycle.id) {
        await updateMovement(db, movement.id, { ...movement, date: after.date });
      }
    }
    await settle(db);
  });
}

/**
 * D2: before a salary is deleted, what it set aside for fixed costs that the previous cycle does
 * not have (they were added later) moves to that cycle, which takes its place.
 */
async function keepLaterReserves(db: Db, salaryId: number): Promise<void> {
  const deleted = await getCycleBySalary(db, salaryId);
  const previous = deleted && previousCycle(deleted, await listCycles(db));
  if (!previous) return;
  const reserves = (await listMovements(db)).filter(isReserve);
  const covered = new Set(
    reserves.filter((r) => r.cycleId === previous.id).map((r) => r.fixedExpenseId),
  );
  for (const reserve of reserves) {
    if (reserve.cycleId !== deleted.id || covered.has(reserve.fixedExpenseId)) continue;
    const moved = { ...reserve, cycleId: previous.id, date: previous.startDate };
    await updateMovement(db, reserve.id, moved);
  }
}

/**
 * Deletes a movement. The database deletes a salary's cycle and what it set aside with it; the
 * payments stay, and take their money from what is left (D2).
 */
export async function removeMovement(db: Db, id: number): Promise<void> {
  await inTransaction(db, async () => {
    const movement = await findMovement(db, id);
    await assertEditable(db, movement);
    await assertNoProblem(db, null, movement);
    if (movement.kind === 'salary') await keepLaterReserves(db, id);
    await deleteMovement(db, id);
    if (movement.kind === 'salary') await settle(db);
  });
}
