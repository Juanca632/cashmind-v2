# Contracts: F8 · Spending by category

## `src/domain/categories.ts`

- `cycleSpending({ cycles, movements, startDate }): CycleSpending`
  - `since`: the start of the current cycle, or `startDate` before the first salary.
  - `totalCents`: the sum of the rows.
  - `rows`: `{ category, amountCents, share }`, without the categories at 0, the largest first. On a tie, the order of `CATEGORIES`.
  - `share`: amount / largest amount, above 0 and up to 1. `null` when the amount is below 0.

## `src/features/spending/spendingUseCases.ts`

- `loadSpending(db): Promise<CycleSpending>`

## Route

- `/spending`: `SpendingScreen`
