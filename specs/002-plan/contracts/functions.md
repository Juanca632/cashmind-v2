# Contracts: F2 · Plan

The functions that connect the layers. Screens only call the use cases and `domain/`'s formatting and validation.

## `src/domain/planRules.ts`

```ts
export interface FixedCostFields {
  name: string;
  /** `null` when the typed text is not a valid amount (see `parseEuros`). */
  amountCents: number | null;
  /** `null` until one is chosen. */
  nextDate: IsoDate | null;
  category: Category | null;
}

/** One entry per wrong field. */
export interface FixedCostErrors {
  name?: 'required';
  amount?: 'invalid';
  nextDate?: 'required';
  category?: 'required';
}

/** R17, R18, R22. An empty object means that it can be saved. Any date is valid. */
export function validateFixedCost(fields: FixedCostFields): FixedCostErrors;

/** '20' → 20. null when it is not a whole number from 0 to 100. Spaces around it are ignored. */
export function parsePercent(text: string): number | null;

/** R23: the salary with the latest date; on the same day, the one with the highest id. */
export function lastSalary(movements: readonly Movement[]): Movement | null;
```

Reused from `src/domain/cycles.ts`: `fixedCostsReserve`, `checkPlan` and `salaryCoversFixedCosts`.

## `src/data/fixedExpenses.ts`

```ts
/** Active or cancelled; null when it does not exist. */
export function getFixedExpense(db: Db, id: number): Promise<FixedExpense | null>;
```

## `src/features/plan/planUseCases.ts`

```ts
export interface Plan {
  /** Active only, soonest payment first. */
  fixedCosts: FixedExpense[];
  totalCents: number;
  /** null until the first one is saved. */
  savingsPercent: number | null;
  /** R23. null without a recorded salary. */
  check: PlanCheck | null;
  /** R24. true without a recorded salary: there is nothing to warn about. */
  salaryCoversFixedCosts: boolean;
  /** R19: the goal that a new % does not change. null without a current cycle. */
  currentGoalCents: number | null;
}

export function loadPlan(db: Db): Promise<Plan>;

/** The name, amount, frequency, next date and category. */
export type FixedCostInput = Omit<FixedExpense, 'id' | 'active'>;

export function addFixedCost(db: Db, input: FixedCostInput): Promise<void>;
export function editFixedCost(db: Db, id: number, input: FixedCostInput): Promise<void>;
export function cancelFixedCost(db: Db, id: number): Promise<void>;

/** An active fixed cost to edit; null when it does not exist or is cancelled. */
export function findFixedCost(db: Db, id: number): Promise<FixedExpense | null>;

export type SaveResult = { saved: true } | { saved: false; maxSavingsPercent: number };

/** Checks the limit and saves in one transaction (R23). The same % again adds nothing. */
export function saveSavingsPercent(db: Db, percent: number): Promise<SaveResult>;
```

`addFixedCost` and `editFixedCost` validate with `validateFixedCost` before writing, so a screen bug cannot save a wrong fixed cost. `saveSavingsPercent` throws if the number is not a whole one from 0 to 100.

## `src/features/shared/useFormAction.ts`

```ts
/**
 * Runs one action at a time, prevents leaving while it runs, and calls `onDone` only if it
 * returned true. An error shows an alert and keeps the form open.
 */
export function useFormAction(onDone: () => void): {
  busy: boolean;
  run: (action: () => Promise<boolean>) => void;
};
```
