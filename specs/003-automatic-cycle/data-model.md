# Data Model: F3 · Automatic cycle

Migration 2 adds a table and two columns. Existing rows are kept.

## FixedPayment (new, `fixed_payments`)

One payment of a fixed cost, as I see it.

| Field            | Rules                                                                                 | Rule    |
| ---------------- | ------------------------------------------------------------------------------------- | ------- |
| `id`             |                                                                                       |         |
| `fixedExpenseId` | The fixed cost it pays                                                                | R17     |
| `dueDate`        | The date it was due. Never changes. **Unique** together with `fixedExpenseId`         | R17     |
| `date`           | The real date: `dueDate` at first; can be edited, up to today                         | R5, R28 |
| `plannedCents`   | The amount in the plan when it was due, greater than 0. Never changes                 | R17     |
| `amountCents`    | The real amount: `plannedCents` at first. 0 = deleted; an edit must be greater than 0 | R17     |
| `category`       | The one of the fixed cost at first; can be edited                                     | R22     |
| `note`           | Optional. Trimmed; an empty note is stored as `null`                                  |         |

## Movement

| Field            | In F3                                                                                                | Rule   |
| ---------------- | ---------------------------------------------------------------------------------------------------- | ------ |
| `fixedPaymentId` | **New column.** The payment it belongs to, or `null`. Deleting the payment row deletes its movements | D3     |
| `fixedExpenseId` | Set on the movements of a payment and on the money set aside for a fixed cost                        | R17    |
| `cycleId`        | Set on the money set aside. Deleting the salary deletes it                                           | R4, D2 |

A payment has up to three movements, written only by `settle`:

| Movement                      | When                                       |
| ----------------------------- | ------------------------------------------ |
| Expense from the pocket       | Part of it was set aside                   |
| Expense from the free balance | It was more than what was set aside for it |
| Transfer, pocket → free       | It was less than what was set aside for it |

## FixedExpense

| Field        | In F3                                                                                                                     | Rule |
| ------------ | ------------------------------------------------------------------------------------------------------------------------- | ---- |
| `paymentDay` | **New column.** Day of the month, 1 to 31. Taken from `nextDate` when I choose it; an edit that keeps `nextDate` keeps it | R17  |
| `nextDate`   | Moves after each payment                                                                                                  | R17  |

## Cycle

| Field                | When a salary is recorded              | When the salary is edited   | When the plan changes |
| -------------------- | -------------------------------------- | --------------------------- | --------------------- |
| `fixedReservedCents` | One payment of each active fixed cost  | Unchanged                   | Unchanged             |
| `goalCents`          | `cycleGoal(...)` with the real reserve | `recalculateGoal(...)` (D2) | Unchanged (R13)       |

## Derived, never stored

- **Set aside now**: `pocketBalance` of the "Fixed costs" pocket.
- **Not used yet**: money set aside that no payment used (`unusedReserves`).
