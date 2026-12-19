# Contracts: F1 · Movements

The functions that connect the layers. Screens only call the use cases and `domain/`'s formatting.

## `src/domain/money.ts`

```ts
/** '12,50' and '12.50' → 1250. null when it is not a positive amount with at most 2 decimals. */
export function parseEuros(text: string): number | null;

/** 197000 → '1,970 €'; 1250 → '12.50 €'; −1000 → '−10 €'. With `sign`, 3500 → '+35 €'. */
export function formatEuros(cents: number, options?: { sign?: boolean }): string;

/** 1250 → '12.50': the text to edit an amount, which parseEuros reads back. */
export function centsToInput(cents: number): string;
```

## `src/domain/movementRules.ts`

```ts
export type RecordableKind = 'expense' | 'salary' | 'other_income' | 'refund';

export interface MovementFields {
  kind: MovementKind;
  amountCents: number | null;
  date: IsoDate;
  category: Category | null;
}

export interface MovementErrors {
  amount?: 'invalid';
  date?: 'future';
  category?: 'required' | 'not_allowed';
}

/** R22: only expenses and refunds have a category. */
export function needsCategory(kind: MovementKind): boolean;

/** R22, R28. An empty object means that it can be saved. */
export function validateMovement(fields: MovementFields, today: IsoDate): MovementErrors;

/** R27: how the total balance changes when `before` becomes `after` (null = deleted). */
export function balanceEffect(before: Movement, after: Movement | null, startDate: IsoDate): number;

/** The cycle that started last, or null before the first salary. */
export function currentCycle(cycles: readonly Cycle[]): Cycle | null;

/** R27: whether a date is before the start of the current (latest) cycle. */
export function isInPreviousCycle(date: IsoDate, cycles: readonly Cycle[]): boolean;
```

## `src/features/movements/movementUseCases.ts`

```ts
/** Saves the movement; a salary also opens its cycle, in the same transaction. */
export function recordMovement(db: Db, input: NewMovement): Promise<void>;

/** What the app must show before an edit or a deletion. Writes nothing. */
export function previewChange(db: Db, id: number, after: MovementChanges | null): Promise<Preview>;

export interface Preview {
  /** The old or the new date is in a previous cycle. */
  previousCycle: boolean;
  effectCents: number;
  /** A salary is being deleted, and its cycle with it. */
  deletesCycle: boolean;
}

/** Saves the edit; a salary also updates its cycle (D2), in the same transaction. */
export function editMovement(db: Db, id: number, changes: MovementChanges): Promise<void>;

/** Deletes the movement; the database deletes a salary's cycle (D2). */
export function removeMovement(db: Db, id: number): Promise<void>;

/** The movements, most recent first, and the total balance. */
export function loadMovements(db: Db): Promise<{ movements: Movement[]; balanceCents: number }>;
```

`NewMovement` is the kind, amount, date, category and note. `MovementChanges` is the same without the kind (FR-009). `recordMovement` and `editMovement` validate with `validateMovement` before writing, so a screen bug cannot save a wrong movement.
