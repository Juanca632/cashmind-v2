# Contracts: F4 · Savings pockets

## `src/domain/savings.ts`

```ts
/** Why a change cannot be saved. */
export type ChangeProblem =
  /** It touches the money of a closed pocket. */
  | { type: 'closed'; pocketId: number }
  /** The place (`null` = free balance) would end below 0. */
  | {
      type: 'short';
      pocketId: number | null;
      /** What the place holds without this movement: the most that can be taken from it. */
      availableCents: number;
      /** How far below 0 it would end, greater than 0. */
      missingCents: number;
    };

export interface Change {
  /** `null` = a new movement. */
  before: Movement | null;
  /** `null` = a deletion. */
  after: MovementDraft | null;
}

/**
 * R10, R11, R26, D3: `null` when the change can be saved. Closed pockets are checked first.
 * - Closed: the amount, date, kind or place of money changes. A note or a category does not.
 * - Short: only for a place that loses money with this change. A savings pocket always; the free
 *   balance only when the movement is a transfer. An expense from the free balance never is.
 */
export function checkChange(
  change: Change,
  movements: readonly Movement[],
  pockets: readonly Pocket[],
  startDate: IsoDate,
): ChangeProblem | null;

/** The free balance after the change, minus the one before it (R27). */
export function freeEffect(change: Change, startDate: IsoDate): number;

export interface CycleSavings {
  goalCents: number;
  savedCents: number;
  /** 0 after "Done". */
  pendingCents: number;
  done: boolean;
}
/** R11: of the current cycle; `null` before the first salary. */
export function cycleSavings(
  cycles: readonly Cycle[],
  movements: readonly Movement[],
  pockets: readonly Pocket[],
): CycleSavings | null;

/** R26: the open savings pockets, and the one that already pays the expense. */
export function payingPockets(pockets: readonly Pocket[], currentId: number | null): Pocket[];

export interface PocketSummary {
  pocket: Pocket;
  balanceCents: number;
}
/** R10: the savings pockets in creation order, open and closed apart, and the total of the open ones. */
export function savingsSummary(
  pockets: readonly Pocket[],
  movements: readonly Movement[],
  startDate: IsoDate,
): { open: PocketSummary[]; closed: PocketSummary[]; totalCents: number };

/** R11: money into a savings pocket, or back to the free balance. */
export type MoveDirection = 'in' | 'out';
export function moveDraft(
  pocketId: number,
  direction: MoveDirection,
  fields: { amountCents: number; date: IsoDate; note: string | null },
): MovementDraft;

/** R10: the move that empties a pocket, or `null` when it holds nothing. */
export function closingMove(
  pocketId: number,
  balanceCents: number,
  today: IsoDate,
): MovementDraft | null;

/** `id` = the pocket being renamed or reopened. Closed pockets do not take a name. */
export function checkPocketName(
  name: string,
  pockets: readonly Pocket[],
  id?: number,
): 'required' | 'taken' | null;
```

## `src/data/pockets.ts`

```ts
export function getPocket(db: Db, id: number): Promise<Pocket | null>;
export function reopenPocket(db: Db, id: number): Promise<void>;
```

## `src/features/savings/savingsUseCases.ts`

```ts
export function loadSavings(db: Db): Promise<SavingsData>;
export function loadPocket(db: Db, id: number): Promise<PocketData | null>;
/** The pocket and how much is free. */
export function loadMoveForm(
  db: Db,
  id: number,
): Promise<(PocketData & { freeCents: number }) | null>;

/** They save, or return what is wrong with the name. */
export function createPocket(db: Db, name: string): Promise<NameProblem | null>;
export function changePocketName(db: Db, id: number, name: string): Promise<NameProblem | null>;
export function reopenSavingsPocket(db: Db, id: number): Promise<NameProblem | null>;
/** One transaction: the closing move and the closing (FR-016). */
export function closeSavingsPocket(db: Db, id: number): Promise<void>;

export function recordMove(db: Db, input: NewMove): Promise<void>;
/** Only the current cycle (R11). */
export function setSavingsDone(db: Db, done: boolean): Promise<void>;
```

## Changed use cases: `src/features/movements/movementUseCases.ts`

A move is edited and deleted with the same `editMovement`, `removeMovement` and `previewChange` as any other movement.

```ts
// NewMovement and MovementChanges gain `fromPocketId?: number | null`; only an expense can have it.
/** Shown in the form before saving; recording, editing and deleting check it again. */
export function findProblem(
  db: Db,
  after: MovementDraft | null,
  before?: Movement | null,
): Promise<ChangeProblem | null>;
// previewChange also returns `problem` and `freeEffectCents`, shown when it is not the total effect.
// loadMovements gains `pocketNames: Map<number, string>` and `savings: CycleSavings | null`.
```
