# Data Model: F1 · Movements

The tables already exist (migration 1, #5). F1 adds no columns.

## Movement

| Field            | In F1                                                                       | Rule     |
| ---------------- | --------------------------------------------------------------------------- | -------- |
| `kind`           | `expense`, `salary`, `other_income` or `refund`. Fixed once recorded        | R12      |
| `amountCents`    | Integer, greater than 0. The kind gives the direction                       | D3       |
| `date`           | A real date, up to today                                                    | R28      |
| `category`       | Required for `expense` and `refund`; `null` for `salary` and `other_income` | R22      |
| `note`           | Optional. Trimmed; an empty note is stored as `null`                        |          |
| `fromPocketId`   | `null` (free balance)                                                       | D3       |
| `toPocketId`     | `null` (free balance)                                                       | D3       |
| `fixedExpenseId` | `null` when recording. An edit keeps the stored value                       | R17 (F3) |
| `cycleId`        | `null` when recording. An edit keeps the stored value                       | D2 (F3)  |

## Cycle

One per salary, created by `openCycle`.

| Field                | Value when the salary is recorded                | When the salary is edited   |
| -------------------- | ------------------------------------------------ | --------------------------- |
| `salaryMovementId`   | The salary                                       | Unchanged                   |
| `startDate`          | The salary's date                                | The salary's new date       |
| `savingsPercent`     | The latest plan version, or 0 when there is none | Unchanged                   |
| `goalCents`          | `cycleGoal(...)`                                 | `recalculateGoal(...)` (D2) |
| `fixedReservedCents` | 0: F1 sets nothing aside                         | Unchanged                   |
| `savingsDone`        | `false`                                          | Unchanged                   |

Deleting the salary deletes its cycle; the database already does this (D2).

## Derived, never stored

- **Total balance**: `totalBalance(movements, startDate)`. Until F6 sets a start date, `EARLIEST_DATE` is used, so every movement counts.
- **Current cycle**: the one with the latest `startDate`.
- **Previous cycle**: a date is in a previous cycle when it is before the start of the current cycle. Without cycles, never.
