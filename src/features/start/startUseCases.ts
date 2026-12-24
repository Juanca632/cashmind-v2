/**
 * The first run and the opening balances (R18). Each use case reads and writes through `data/`,
 * asks `domain/` for every result, and calculates nothing itself.
 */
import type { Db } from '@/data/db';
import { listFixedExpenses, updateFixedExpense } from '@/data/fixedExpenses';
import { listFixedPayments } from '@/data/fixedPayments';
import { deleteMovement, insertMovement, listMovements, updateMovement } from '@/data/movements';
import { listPlanVersions } from '@/data/planVersions';
import { insertPocket, listPockets } from '@/data/pockets';
import { deleteEverything } from '@/data/reset';
import { getSettings, updateSettings } from '@/data/settings';
import { inTransaction } from '@/data/transaction';
import { addDays } from '@/domain/dates';
import { duePayments } from '@/domain/fixedPayments';
import { checkChange, type ChangeProblem } from '@/domain/savings';
import {
  firstDate,
  openingDraft,
  openingEffect,
  validateOpenings,
  validateStartDate,
  type Openings,
} from '@/domain/start';
import type { IsoDate, Movement, Pocket } from '@/domain/types';

import { today } from '../shared/today';

export interface SetupData {
  /** Something was recorded before the setup: test data, or data from an older version. */
  hasData: boolean;
  /** The start date cannot be later than this; `null` = nothing recorded. */
  firstDate: IsoDate | null;
  /** The open savings pockets. */
  pockets: Pocket[];
}

export interface OpeningsData {
  startDate: IsoDate;
  accountCents: number;
  /** The open savings pockets, and the closed ones that had an opening balance. */
  pockets: { pocket: Pocket; amountCents: number }[];
}

export interface OpeningsPreview {
  /** R27: how much the current balance changes. */
  effectCents: number;
  freeEffectCents: number;
  /** Why it cannot be saved, by pocket; empty when it can (R10, D3). */
  problems: Map<number, ChangeProblem>;
}

/** What the setup needs to know before it asks anything. */
export async function loadSetup(db: Db): Promise<SetupData> {
  const [movements, payments] = [await listMovements(db), await listFixedPayments(db)];
  const pockets = (await listPockets(db)).filter(({ type }) => type === 'savings');
  const recorded = [
    movements,
    payments,
    pockets,
    await listFixedExpenses(db),
    await listPlanVersions(db),
  ];
  return {
    hasData: recorded.some((rows) => rows.length > 0),
    firstDate: firstDate(movements, payments),
    pockets: pockets.filter(({ closedAt }) => closedAt === null),
  };
}

/** FR-014: only the setup can use what deletes or sets the start. */
async function assertNotStarted(db: Db): Promise<void> {
  if ((await getSettings(db)).startDate !== null) throw new Error('The app is already set up.');
}

/** FR-013: deletes everything that was recorded before the setup. */
export async function startFromZero(db: Db): Promise<void> {
  await inTransaction(db, async () => {
    await assertNotStarted(db);
    await deleteEverything(db);
  });
}

/** The form already shows these errors; this stops a screen bug from saving bad data. */
async function assertValid(db: Db, openings: Openings): Promise<void> {
  if (validateOpenings(openings, await listPockets(db))) {
    throw new Error('Invalid opening balances');
  }
}

/** FR-005: the start date, the new pockets and the opening balances: all, or nothing. */
export async function saveStart(db: Db, startDate: IsoDate, openings: Openings): Promise<void> {
  await inTransaction(db, async () => {
    await assertNotStarted(db);
    const first = firstDate(await listMovements(db), await listFixedPayments(db));
    const wrong = validateStartDate(startDate, today(), first);
    if (wrong) throw new Error(`Invalid start date: ${wrong}`);
    await assertValid(db, openings);
    await updateSettings(db, { ...(await getSettings(db)), startDate });
    await writeOpenings(db, startDate, openings);
    await skipOldPayments(db, startDate);
  });
}

/** R18: what a kept fixed cost owed before the start date is already in the opening balances. */
async function skipOldPayments(db: Db, startDate: IsoDate): Promise<void> {
  for (const fixed of await listFixedExpenses(db)) {
    const { nextDate } = duePayments(fixed, addDays(startDate, -1));
    if (nextDate !== fixed.nextDate) await updateFixedExpense(db, fixed.id, { ...fixed, nextDate });
  }
}

const openingOf = (movements: readonly Movement[], pocketId: number | null) =>
  movements.find((m) => m.kind === 'opening' && m.toPocketId === pocketId) ?? null;

/** One opening movement per place with money; none for 0 (D3). Creates the new pockets. */
async function writeOpenings(db: Db, startDate: IsoDate, openings: Openings): Promise<void> {
  const movements = await listMovements(db);

  async function write(pocketId: number | null, amountCents: number): Promise<void> {
    const before = openingOf(movements, pocketId);
    const after = openingDraft(pocketId, amountCents, startDate);
    if (before && after) await updateMovement(db, before.id, after);
    else if (before) await deleteMovement(db, before.id);
    else if (after) await insertMovement(db, after);
  }

  // `assertValid` already refused an amount that is `null`.
  await write(null, openings.accountCents!);
  for (const { pocketId, name, amountCents } of openings.pockets) {
    const createdAt = new Date().toISOString();
    const id =
      pocketId ?? (await insertPocket(db, { name: name.trim(), type: 'savings', createdAt })).id;
    await write(id, amountCents!);
  }
}

async function requireStartDate(db: Db): Promise<IsoDate> {
  const { startDate } = await getSettings(db);
  if (startDate === null) throw new Error('The app is not set up yet.');
  return startDate;
}

/** The opening balances as they are saved. */
export async function loadOpenings(db: Db): Promise<OpeningsData> {
  const startDate = await requireStartDate(db);
  const movements = await listMovements(db);
  const amount = (pocketId: number | null) => openingOf(movements, pocketId)?.amountCents ?? 0;
  return {
    startDate,
    accountCents: amount(null),
    pockets: (await listPockets(db))
      .filter(({ type }) => type === 'savings')
      .map((pocket) => ({ pocket, amountCents: amount(pocket.id) }))
      .filter(({ pocket, amountCents }) => pocket.closedAt === null || amountCents !== 0),
  };
}

/** What saving these opening balances would do. Writes nothing. */
export async function previewOpenings(db: Db, openings: Openings): Promise<OpeningsPreview> {
  await assertValid(db, openings);
  const startDate = await requireStartDate(db);
  const [movements, pockets] = [await listMovements(db), await listPockets(db)];
  const problems = new Map<number, ChangeProblem>();
  for (const { pocketId, amountCents } of openings.pockets) {
    if (pocketId === null) continue;
    const before = openingOf(movements, pocketId);
    const after = openingDraft(pocketId, amountCents!, startDate);
    if (!before && !after) continue;
    const problem = checkChange({ before, after }, movements, pockets, startDate);
    if (problem) problems.set(pocketId, problem);
  }
  return { ...openingEffect(movements, openings), problems };
}

/** FR-008: corrects the amounts and adds the new pockets. */
export async function saveOpenings(db: Db, openings: Openings): Promise<void> {
  await inTransaction(db, async () => {
    const { problems } = await previewOpenings(db, openings);
    if (problems.size > 0) throw new Error('These opening balances cannot be saved');
    await writeOpenings(db, await requireStartDate(db), openings);
  });
}
