/**
 * What the savings screens can do. Editing and deleting a move is in `movementUseCases.ts`,
 * with the other movements. Only use cases open transactions, never repositories.
 */
import { listCycles, updateCycle } from '@/data/cycles';
import type { Db } from '@/data/db';
import { insertMovement, listMovements } from '@/data/movements';
import {
  closePocket,
  getPocket,
  insertPocket,
  listPockets,
  renamePocket,
  reopenPocket,
} from '@/data/pockets';
import { inTransaction } from '@/data/transaction';
import { freeBalance, pocketBalance } from '@/domain/balances';
import { currentCycle } from '@/domain/movementRules';
import {
  checkPocketName,
  closingMove,
  cycleSavings,
  moveDraft,
  pocketChange,
  savingsSummary,
  type CycleSavings,
  type MoneyNow,
  type MoveDirection,
  type SavingsSummary,
} from '@/domain/savings';
import type { IsoDate, Movement, Pocket } from '@/domain/types';

import {
  assertNoProblem,
  assertValid,
  balanceStart,
  cleanNote,
} from '../movements/movementUseCases';
import { today } from '../shared/today';

export type NameProblem = NonNullable<ReturnType<typeof checkPocketName>>;

export interface SavingsData extends SavingsSummary {
  /** R11: `null` before the first salary. */
  cycle: CycleSavings | null;
  /** How much each open pocket has changed this cycle, by its id. */
  changes: ReadonlyMap<number, number>;
}

export interface PocketData {
  pocket: Pocket;
  balanceCents: number;
  /** How much it has changed this cycle. */
  changeCents: number;
  /** Most recent first. */
  movements: Movement[];
}

export interface NewMove {
  pocketId: number;
  direction: MoveDirection;
  amountCents: number;
  date: IsoDate;
  note: string | null;
}

async function requireSavingsPocket(db: Db, id: number): Promise<Pocket> {
  const pocket = await getPocket(db, id);
  if (pocket?.type !== 'savings') throw new Error('This savings pocket does not exist.');
  return pocket;
}

async function loadMoney(db: Db): Promise<MoneyNow> {
  return {
    movements: await listMovements(db),
    pockets: await listPockets(db),
    cycles: await listCycles(db),
    startDate: await balanceStart(db),
  };
}

/** Everything the savings screen shows. */
export async function loadSavings(db: Db): Promise<SavingsData> {
  const { pockets, movements, cycles, startDate } = await loadMoney(db);
  const summary = savingsSummary(pockets, movements, startDate);
  return {
    ...summary,
    cycle: cycleSavings(cycles, movements, pockets),
    changes: new Map(
      summary.open.map(({ pocket: { id } }) => [id, pocketChange(id, movements, cycles)]),
    ),
  };
}

/** One savings pocket; `null` when it does not exist. */
export async function loadPocket(db: Db, id: number): Promise<PocketData | null> {
  const pocket = await getPocket(db, id);
  if (pocket?.type !== 'savings') return null;
  const movements = await listMovements(db);
  return {
    pocket,
    balanceCents: pocketBalance(movements, id, await balanceStart(db)),
    changeCents: pocketChange(id, movements, await listCycles(db)),
    movements: movements.filter((m) => m.fromPocketId === id || m.toPocketId === id).reverse(),
  };
}

export interface MoveFormData {
  pocket: Pocket;
  balanceCents: number;
  freeCents: number;
  now: MoneyNow;
}

/** What the form to move money needs; `null` when the pocket does not exist. */
export async function loadMoveForm(db: Db, id: number): Promise<MoveFormData | null> {
  const pocket = await getPocket(db, id);
  if (pocket?.type !== 'savings') return null;
  const now = await loadMoney(db);
  return {
    pocket,
    balanceCents: pocketBalance(now.movements, id, now.startDate),
    freeCents: freeBalance(now.movements, now.startDate),
    now,
  };
}

/** Saves the pocket, or returns what is wrong with its name (FR-001). */
export async function createPocket(db: Db, name: string): Promise<NameProblem | null> {
  return inTransaction(db, async () => {
    const problem = checkPocketName(name, await listPockets(db));
    if (problem) return problem;
    const createdAt = new Date().toISOString();
    await insertPocket(db, { name: name.trim(), type: 'savings', createdAt });
    return null;
  });
}

/** Renames the pocket, or returns what is wrong with its new name (FR-001). */
export async function changePocketName(
  db: Db,
  id: number,
  name: string,
): Promise<NameProblem | null> {
  return inTransaction(db, async () => {
    await requireSavingsPocket(db, id);
    const problem = checkPocketName(name, await listPockets(db), id);
    if (!problem) await renamePocket(db, id, name.trim());
    return problem;
  });
}

/** R11: moves money into a pocket, or back to the free balance. */
export async function recordMove(db: Db, input: NewMove): Promise<void> {
  const { pocketId, direction, amountCents, date } = input;
  const draft = moveDraft(pocketId, direction, { amountCents, date, note: cleanNote(input.note) });
  await inTransaction(db, async () => {
    await assertValid(db, draft);
    await requireSavingsPocket(db, pocketId);
    await assertNoProblem(db, draft);
    await insertMovement(db, draft);
  });
}

/** R10: sends everything to the free balance and closes the pocket: both, or nothing (FR-016). */
export async function closeSavingsPocket(db: Db, id: number): Promise<void> {
  await inTransaction(db, async () => {
    const { closedAt } = await requireSavingsPocket(db, id);
    if (closedAt !== null) throw new Error('This pocket is already closed.');
    const held = pocketBalance(await listMovements(db), id, await balanceStart(db));
    const move = closingMove(id, held, today());
    if (move) {
      // With the phone's date before the start date, the money would stay in the closed pocket.
      await assertValid(db, move);
      await insertMovement(db, move);
    }
    await closePocket(db, id, new Date().toISOString());
  });
}

/** R10: opens it again, with 0 €, or returns `taken` if an open pocket has its name (FR-017). */
export async function reopenSavingsPocket(db: Db, id: number): Promise<NameProblem | null> {
  return inTransaction(db, async () => {
    const { name } = await requireSavingsPocket(db, id);
    const problem = checkPocketName(name, await listPockets(db), id);
    if (!problem) await reopenPocket(db, id);
    return problem;
  });
}

/** R11: "Done for this cycle", or its undo. Only the current cycle changes. */
export async function setSavingsDone(db: Db, done: boolean): Promise<void> {
  await inTransaction(db, async () => {
    const cycle = currentCycle(await listCycles(db));
    if (!cycle) throw new Error('There is no cycle yet.');
    await updateCycle(db, cycle.id, { ...cycle, savingsDone: done });
  });
}
