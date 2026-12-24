# Contracts: F5 · Home

## `src/domain/home.ts`

```ts
export interface HomeSummary {
  /** R1 */
  balanceCents: number;
  /** R6: negative when I spent more than my plan allows. */
  canSpendCents: number;
  /** Can spend is below 0. */
  overspent: boolean;
  /** R11: of the current cycle; `null` before the first salary. */
  savings: CycleSavings | null;
  /** R11: something is still to save, so the app reminds me. */
  savingsPending: boolean;
  /** R24: the salary of the current cycle does not cover the fixed costs it had. */
  salaryTooLow: boolean;
}

export function homeSummary(input: {
  cycles: readonly Cycle[];
  movements: readonly Movement[];
  pockets: readonly Pocket[];
  startDate: IsoDate;
}): HomeSummary;

/** R2: the rows dated on or after the start of the current cycle, in the same order; all of them before the first salary. */
export function rowsOfCycle(rows: readonly ListRow[], cycles: readonly Cycle[]): ListRow[];
```

## `src/features/home/homeUseCases.ts`

```ts
export interface HomeData extends HomeSummary, RowsData {}
export function loadHome(db: Db): Promise<HomeData>;
```

## Changed: `src/features/movements/movementUseCases.ts`

```ts
/** The rows of a list and the names they show. */
export interface RowsData {
  rows: ListRow[];
  names: Map<number, string>;
  pocketNames: Map<number, string>;
}
// loadMovements returns RowsData. The balance and the savings move to loadHome.
```
