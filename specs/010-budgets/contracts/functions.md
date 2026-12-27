# Contracts: F9 · Budgets

The full contract of each domain function is in the comments of `src/domain/budgets.ts`.

## `src/domain/budgets.ts`

- `budgetsSummary(pockets, movements, startDate)`: the open budgets with what they hold, and the total.
- `maxBudgetCents(freeCents, currentCents)`: the most that a budget can hold.
- `checkBudget(fields, freeCents, currentCents)`: what is wrong with a budget before saving it.
- `setAsideDraft(budgetId, amountCents, date)`: the transfer that fills a budget.
- `setAsideCents(movements, budgetId, startDate)`: what a budget held before its payment.
- `budgetPaymentMovements(payment, setAside)`: the movements of a payment.
- `budgetPayments(movements)`: the payments, read back from their movements.
- `budgetPaymentExpense(payment)`: the payment as one expense with its full amount.
- `budgetPaymentEffect(before, after, setAside, startDate)`: what a correction changes (R27).

## `src/features/budgets/budgetUseCases.ts`

- `loadBudgets(db)`, `loadBudget(db, id)`: `null` when the budget does not exist or is not open.
- `createBudget(db, input)`, `changeBudget(db, id, input)`: return the errors, or `null` when it is saved.
- `payBudget(db, id, payment)`, `cancelBudget(db, id)`
- `loadBudgetPayment(db, id)`, `previewBudgetPayment(db, id, changes | null)`, `editBudgetPayment(db, id, changes)`, `removeBudgetPayment(db, id)`

## Routes

- `/pockets`: savings and budgets.
- `/budgets/new`, `/budgets/[id]`, `/budgets/[id]/edit`, `/budgets/[id]/pay`
- `/budgets/[id]/payment`: corrects the payment of a paid budget.
