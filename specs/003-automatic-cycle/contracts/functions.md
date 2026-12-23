# Contracts: F3 · Automatic cycle

## `src/domain/fixedPayments.ts`

```ts
/** R17: the payment after `date`. Monthly: next month on `paymentDay`, or its last day. */
export function nextPaymentDate(date: IsoDate, frequency: Frequency, paymentDay: number): IsoDate;

export interface DuePayments {
  /** Every date due up to today, today included, oldest first. */
  dates: IsoDate[];
  /** The first date after today. */
  nextDate: IsoDate;
}

/** R17: what a fixed cost owes today, without the due dates already `paid`. */
export function duePayments(
  fixed: Pick<FixedExpense, 'nextDate' | 'frequency' | 'paymentDay' | 'active'>,
  today: IsoDate,
  paid?: ReadonlySet<IsoDate>,
): DuePayments;

/** R17: the day of the month of a new or edited fixed cost. */
export function paymentDayFor(chosen, before): number;

/** R4: money set aside for one payment of one fixed cost. */
export type Reserve = Pick<Movement, 'id' | 'date' | 'amountCents' | 'fixedExpenseId'>;
export function isReserve(movement: Movement): boolean;

export interface Allocation {
  paymentId: number;
  /** The money set aside that it used, or `null`. */
  reserveId: number | null;
  /** Paid with money set aside. */
  fromPocketCents: number;
  /** Paid from the free balance. */
  fromFreeCents: number;
  /** Set aside for it and not needed: back to the free balance. */
  releasedCents: number;
}

/**
 * R5, R17, D3: where each payment takes its money from. The order of both lists does not matter.
 * fromPocket + fromFree = the payment's amount, and the pocket never goes below 0.
 */
export function settlePayments(
  reserves: readonly Reserve[],
  payments: readonly FixedPayment[],
): Allocation[];

/** The movements of a payment, without parts of 0. Replaces `fixedCostPayment` of cycles.ts. */
export function paymentMovements(
  payment: FixedPayment,
  allocation: Allocation,
  fixedPocketId: number,
): MovementDraft[];

/** R17: the money set aside that no payment used: it follows the plan. */
export function unusedReserves<R extends Reserve>(
  reserves: readonly R[],
  payments: readonly FixedPayment[],
): R[];

/** The payment as one expense with its full amount. */
export function paymentExpense(payment: FixedPayment): Movement;

/** What saving a date in the past will record. */
export function dueTotal(amountCents: number, dates: readonly IsoDate[]): number;
```

## `src/domain/cycles.ts`

```ts
export interface OpenedCycle {
  cycle: Omit<Cycle, 'id'>;
  /** Changed: one transfer per active fixed cost, instead of a single one. */
  reserves: MovementDraft[];
  salaryCoversFixedCosts: boolean;
}

/** R4: the transfer that sets aside one payment of a fixed cost. */
export function reserveFor(fixed: FixedExpense, date: IsoDate, pocketId: number): MovementDraft;
```

## `src/domain/movementList.ts`

```ts
export type ListRow =
  | { type: 'movement'; movement: Movement }
  | { type: 'payment'; payment: FixedPayment }
  | { type: 'setAside'; cycleId: number; date: IsoDate; amountCents: number };

/** Most recent first. One row per payment and per salary's reserve; deleted payments are left out. */
export function movementRows(
  movements: readonly Movement[],
  payments: readonly FixedPayment[],
): ListRow[];
```

## `src/data/`

```ts
// transaction.ts — waits for the one that is running. Never call it inside another one.
export function inTransaction<T>(db: Db, task: () => Promise<T>): Promise<T>;

// fixedPayments.ts
export function insertFixedPayment(db: Db, payment: FixedPaymentInput): Promise<FixedPayment>;
export function updateFixedPayment(db: Db, id: number, changes: FixedPaymentChanges): Promise<void>;
export function getFixedPayment(db: Db, id: number): Promise<FixedPayment | null>;
export function listFixedPayments(db: Db): Promise<FixedPayment[]>;
```

## `src/features/cycle/cycleUseCases.ts`

```ts
/** Records every payment due, moves the next dates and settles. Returns how many it recorded. */
export function payDueFixedCosts(db: Db, today: IsoDate): Promise<number>;

/** For other use cases, inside their transaction. */
export function payDueInTransaction(db: Db, today: IsoDate): Promise<number>;
/** Recalculates the movements of every payment and rewrites only those that changed. */
export function settle(db: Db): Promise<void>;

export function findPayment(db: Db, id: number): Promise<PaymentWithName | null>;
export function previewPayment(
  db: Db,
  id: number,
  changes: PaymentChanges | null,
): Promise<Preview>;
export function editPayment(db: Db, id: number, changes: PaymentChanges): Promise<void>;
export function removePayment(db: Db, id: number): Promise<void>;
```

## Changed use cases

```ts
// movements/movementUseCases.ts
/** R24: `false` when the salary does not cover the fixed costs; `true` for anything else. */
export function recordMovement(
  db: Db,
  input: NewMovement,
): Promise<{ salaryCoversFixedCosts: boolean }>;
/** `rows` replaces `movements`; `names` gives the name of each fixed cost. */
export function loadMovements(
  db: Db,
): Promise<{ rows: ListRow[]; names: Map<number, string>; balanceCents: number }>;

// plan/planUseCases.ts
/** How many payments a date in the past will record, and their total (FR-016). */
export function previewDue(
  db: Db,
  id: number | null,
  input: FixedCostInput,
  /** The next date the form opened with: unchanged, it does not count as chosen. */
  shownDate?: IsoDate,
): Promise<{ count: number; totalCents: number }>;
// Plan gains `setAsideCents`. addFixedCost, editFixedCost and cancelFixedCost also adjust the
// current cycle's reserve, pay what is due and settle, in one transaction.
```

`editMovement` and `removeMovement` settle after changing a salary, and refuse the movements of a payment or of a reserve (FR-013).
