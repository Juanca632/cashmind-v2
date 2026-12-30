# Contracts: F10 · Upcoming payments

## `src/domain/upcoming.ts`

- `UPCOMING_DAYS = 14`
- `upcomingPayments({ fixedExpenses, fixedPayments, budgets, today })`: the list of R29, in order. `budgets` are the open ones with what they hold, from `budgetsSummary`. Each entry has `source` (`fixed` or `budget`), `id`, `name`, `date`, `amountCents` and `status` (`overdue`, `today` or `upcoming`).

## `src/domain/budgets.ts`

- `BudgetFields` gets `dueDate: IsoDate | null`, and `BudgetErrors` gets `dueDate?: 'past'`.
- `checkBudget(fields, freeCents, current, today)`: `current` is what the budget holds and its date now. A date before today is wrong, unless it is the one that the budget already has.

## `src/data/pockets.ts`

- `Pocket.dueDate`: `null` except in a budget with a date.
- `setPocketDueDate(db, id, dueDate | null)`

## `src/features/home/homeUseCases.ts`

- `loadHome(db)`: also returns `upcoming`.
