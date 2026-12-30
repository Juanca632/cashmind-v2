/**
 * Savings pockets: what can be moved or paid, what each pocket holds, and what is still to save
 * this cycle (R10, R11, R26, R27, D3). All amounts are integer cents.
 */
import { freeBalance, pocketBalance } from './balances';
import { pendingSavings, savedThisCycle } from './cycles';
import { currentCycle } from './movementRules';
import type { Cycle, IsoDate, Movement, MovementDraft, Pocket } from './types';

/** Why a change cannot be saved. */
export type ChangeProblem =
  /** It changes the money of a closed pocket (R10). */
  | { type: 'closed'; pocketId: number }
  /** A place would end below 0 (R11, R26, D3). */
  | {
      type: 'short';
      /** `null` = free balance. */
      pocketId: number | null;
      /** What the place holds without this movement (`before` taken away, `after` not added). */
      availableCents: number;
      /** How far below 0 the place would end, greater than 0. */
      missingCents: number;
    };

export interface Change {
  /** The movement as it is saved now. `null` = it is new. */
  before: Movement | null;
  /** The movement as it will be. `null` = it is deleted. */
  after: MovementDraft | null;
}

/** A draft as `balances.ts` needs it; the id and the cycle do not change any balance. */
const asMovement = (draft: MovementDraft): Movement => ({ id: 0, cycleId: null, ...draft });

/** What a place holds: a pocket, or the free balance (`null`). */
function held(movements: readonly Movement[], place: number | null, startDate: IsoDate): number {
  return place === null
    ? freeBalance(movements, startDate)
    : pocketBalance(movements, place, startDate);
}

const MONEY_FIELDS = ['amountCents', 'date', 'kind', 'fromPocketId', 'toPocketId'] as const;

/** Whether something other than the note or the category changes. */
function changesMoney({ before, after }: Change): boolean {
  if (!before || !after) return true;
  return MONEY_FIELDS.some((field) => before[field] !== after[field]);
}

/**
 * R10, R11, R26, D3: `null` when the change can be saved.
 * - `closed` is checked first: a closed savings pocket is in `before` or `after`, and the amount,
 *   date, kind or places change (or the movement is new or deleted). Changing only the note or
 *   the category is fine.
 * - `short` is only for a place that **loses** money with this change and ends below 0. A savings
 *   pocket always counts, and is reported before the free balance. The free balance counts only
 *   if the movement is a `transfer`: an expense from it is never blocked.
 * - Other pockets (`fixed`, `budget`) are not checked.
 *
 * `movements` is everything saved now, `before` included. Only movements dated on or after
 * `startDate` count (D1).
 */
export function checkChange(
  change: Change,
  movements: readonly Movement[],
  pockets: readonly Pocket[],
  startDate: IsoDate,
): ChangeProblem | null {
  const { before, after } = change;
  const savings = pockets.filter((pocket) => pocket.type === 'savings');

  if (changesMoney(change)) {
    const closed = savings.find(
      ({ id, closedAt }) =>
        closedAt !== null &&
        [before, after].some((m) => m !== null && (m.fromPocketId === id || m.toPocketId === id)),
    );
    if (closed) return { type: 'closed', pocketId: closed.id };
  }

  const others = movements.filter((m) => m.id !== before?.id);
  const isTransfer = (after ?? before)?.kind === 'transfer';
  const places: (number | null)[] = savings.map(({ id }) => id);
  if (isTransfer) places.push(null);
  for (const place of places) {
    const availableCents = held(others, place, startDate);
    const now = availableCents + held(before ? [before] : [], place, startDate);
    const then = availableCents + held(after ? [asMovement(after)] : [], place, startDate);
    if (then < now && then < 0) {
      return { type: 'short', pocketId: place, availableCents, missingCents: -then };
    }
  }
  return null;
}

/** R27: how much the free balance changes with this change (after − before). */
export function freeEffect(change: Change, startDate: IsoDate): number {
  const { before, after } = change;
  return (
    freeBalance(after ? [asMovement(after)] : [], startDate) -
    freeBalance(before ? [before] : [], startDate)
  );
}

export interface CycleSavings {
  goalCents: number;
  /** R11: saved this cycle, never below 0. */
  savedCents: number;
  /** R11: still to save; 0 after "Done for this cycle". */
  pendingCents: number;
  /** "Done for this cycle". */
  done: boolean;
}

/**
 * R11: the savings of the current cycle (the one that started last); `null` before the first
 * salary. Closed savings pockets count too: closing one is taking out savings (R10).
 */
export function cycleSavings(
  cycles: readonly Cycle[],
  movements: readonly Movement[],
  pockets: readonly Pocket[],
): CycleSavings | null {
  const cycle = currentCycle(cycles);
  if (!cycle) return null;
  const { startDate, goalCents, savingsDone: done } = cycle;
  const ids = new Set(pockets.filter(({ type }) => type === 'savings').map(({ id }) => id));
  const savedCents = savedThisCycle(movements, { start: startDate, nextStart: null }, ids);
  return { goalCents, savedCents, pendingCents: pendingSavings(goalCents, savedCents, done), done };
}

/** R11: how much of the goal is saved, from 0 to 1, for its bar. */
export function savedShare({ savedCents, goalCents }: CycleSavings): number {
  return goalCents === 0 ? 0 : Math.min(1, savedCents / goalCents);
}

/**
 * How much the money of a pocket has changed in the current cycle; 0 before the first salary. Its
 * opening balance is not a change: that money was already there (R18).
 */
export function pocketChange(
  pocketId: number,
  movements: readonly Movement[],
  cycles: readonly Cycle[],
): number {
  const cycle = currentCycle(cycles);
  if (!cycle) return 0;
  const changes = movements.filter(({ kind }) => kind !== 'opening');
  return pocketBalance(changes, pocketId, cycle.startDate);
}

/**
 * R26: the pockets that can pay an expense: the open ones for savings, and the one that already
 * pays it (`currentId`), even if it is closed.
 */
export function payingPockets(pockets: readonly Pocket[], currentId: number | null): Pocket[] {
  return pockets.filter(
    ({ id, type, closedAt }) => type === 'savings' && (closedAt === null || id === currentId),
  );
}

export interface PocketSummary {
  pocket: Pocket;
  balanceCents: number;
}

export interface SavingsSummary {
  open: PocketSummary[];
  closed: PocketSummary[];
  /** Everything in the open savings pockets. */
  totalCents: number;
}

/** R10: the savings pockets (no other type), in the order of `pockets`, with what each holds. */
export function savingsSummary(
  pockets: readonly Pocket[],
  movements: readonly Movement[],
  startDate: IsoDate,
): SavingsSummary {
  const summaries = pockets
    .filter(({ type }) => type === 'savings')
    .map((pocket) => ({ pocket, balanceCents: pocketBalance(movements, pocket.id, startDate) }));
  const open = summaries.filter(({ pocket }) => pocket.closedAt === null);
  return {
    open,
    closed: summaries.filter(({ pocket }) => pocket.closedAt !== null),
    totalCents: open.reduce((sum, { balanceCents }) => sum + balanceCents, 0),
  };
}

/** R11: `in` = from the free balance to the pocket; `out` = back to the free balance. */
export type MoveDirection = 'in' | 'out';

/** R11, D3: the transfer that moves money into or out of a savings pocket. */
export function moveDraft(
  pocketId: number,
  direction: MoveDirection,
  fields: { amountCents: number; date: IsoDate; note: string | null },
): MovementDraft {
  return {
    ...fields,
    kind: 'transfer',
    fromPocketId: direction === 'in' ? null : pocketId,
    toPocketId: direction === 'in' ? pocketId : null,
    category: null,
    fixedExpenseId: null,
    fixedPaymentId: null,
    budgetId: null,
  };
}

/** Everything saved now: what the form needs to say what a move will do. */
export interface MoneyNow {
  movements: readonly Movement[];
  pockets: readonly Pocket[];
  cycles: readonly Cycle[];
  startDate: IsoDate;
}

export interface MoveResult {
  freeCents: number;
  pocketCents: number;
  /** R11: this move fits, and is the one that reaches the goal of the cycle. */
  reachesGoal: boolean;
}

/** R11: what there will be after a new move. A place ends below 0 when the move does not fit. */
export function moveResult(
  pocketId: number,
  draft: MovementDraft,
  { movements, pockets, cycles, startDate }: MoneyNow,
): MoveResult {
  const after = [...movements, asMovement(draft)];
  const pending = (list: readonly Movement[]) =>
    cycleSavings(cycles, list, pockets)?.pendingCents ?? 0;
  const freeCents = freeBalance(after, startDate);
  return {
    freeCents,
    pocketCents: pocketBalance(after, pocketId, startDate),
    reachesGoal: freeCents >= 0 && pending(movements) > 0 && pending(after) === 0,
  };
}

export interface QuickMove {
  /** `goal`: what is left to save this cycle. `all`: everything in the pocket. */
  type: 'goal' | 'all' | 'round';
  amountCents: number;
}

const ROUND_CENTS = [5000, 10000];

/** The amounts offered with one tap for a move dated today: only those that fit. */
export function quickMoves(
  pocketId: number,
  direction: MoveDirection,
  today: IsoDate,
  now: MoneyNow,
): QuickMove[] {
  const { movements, startDate } = now;
  const after = (amountCents: number) =>
    moveResult(
      pocketId,
      moveDraft(pocketId, direction, { amountCents, date: today, note: null }),
      now,
    );
  const first: QuickMove =
    direction === 'in'
      ? {
          type: 'goal',
          amountCents: cycleSavings(now.cycles, movements, now.pockets)?.pendingCents ?? 0,
        }
      : { type: 'all', amountCents: pocketBalance(movements, pocketId, startDate) };
  const available = held(movements, direction === 'in' ? null : pocketId, startDate);
  // After taking out more than I moved in, what is pending does not reach the goal (R11).
  const useful = first.type === 'all' || after(first.amountCents).reachesGoal;
  const round = ROUND_CENTS.filter((cents) => !useful || cents !== first.amountCents);
  return [
    ...(useful ? [first] : []),
    ...round.map((amountCents): QuickMove => ({ type: 'round', amountCents })),
  ].filter(({ amountCents }) => amountCents > 0 && amountCents <= available);
}

/** R10: the move, dated today and without a note, that empties a pocket; `null` if it holds 0. */
export function closingMove(
  pocketId: number,
  balanceCents: number,
  today: IsoDate,
): MovementDraft | null {
  if (balanceCents === 0) return null;
  return moveDraft(pocketId, 'out', { amountCents: balanceCents, date: today, note: null });
}

const normalized = (name: string) => name.trim().toLowerCase();

/**
 * R10: whether a savings pocket can have this name. Spaces around it and capital letters do not
 * matter. Only **open savings** pockets take a name. `id` is the pocket that is being renamed or
 * reopened: it does not compete with itself.
 */
export function checkPocketName(
  name: string,
  pockets: readonly Pocket[],
  id?: number,
): 'required' | 'taken' | null {
  const wanted = normalized(name);
  if (wanted === '') return 'required';
  const taken = pockets.some(
    (pocket) =>
      pocket.type === 'savings' &&
      pocket.closedAt === null &&
      pocket.id !== id &&
      normalized(pocket.name) === wanted,
  );
  return taken ? 'taken' : null;
}
