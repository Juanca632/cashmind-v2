# Data Model: F2 · Plan

The tables already exist (migration 1, #5). F2 adds no columns.

## FixedExpense

| Field         | In F2                                                                        | Rule |
| ------------- | ---------------------------------------------------------------------------- | ---- |
| `name`        | Required. Trimmed; a name with only spaces is empty                          |      |
| `amountCents` | Integer, greater than 0                                                      | R17  |
| `frequency`   | `monthly` (default in the form) or `every_4_weeks`                           | R17  |
| `nextDate`    | Required. Any real date, past or future                                      | R18  |
| `category`    | Required, one of the fixed list                                              | R22  |
| `active`      | `true` when added; cancelling sets it to `false`, for good. An edit keeps it |      |

## PlanVersion

| Field            | In F2                                                            | Rule |
| ---------------- | ---------------------------------------------------------------- | ---- |
| `savingsPercent` | Integer from 0 to 100, within the maximum when there is a salary | R23  |
| `createdAt`      | The moment it is saved. Rows are only added, never edited        | R19  |

The current savings % is the latest version. Without any version there is no % yet, and a salary opens its cycle with 0 % (F1).

## Cycle

Not written by F2.

## Derived, never stored

- **Total**: `fixedCostsReserve(fixedExpenses)`: one payment of each active fixed cost.
- **Last salary**: `lastSalary(movements)`.
- **Weight, maximum and whether the current % fits**: `checkPlan(lastSalaryCents, total, savingsPercent)`; `null` without a salary.
- **The salary covers the fixed costs**: `salaryCoversFixedCosts(lastSalaryCents, total)`.
