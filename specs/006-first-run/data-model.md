# Data Model: F6 · First run

No schema changes. This is how F6 uses the existing tables.

## Settings

| Field       | Rules                                                                                    | Rule |
| ----------- | ---------------------------------------------------------------------------------------- | ---- |
| `startDate` | `null` = never set up. Up to today, and not later than the first movement. Set only once | R18  |

## Movement (`kind = 'opening'`)

| Field         | Value                                              | Rule     |
| ------------- | -------------------------------------------------- | -------- |
| `date`        | the start date                                     | R18, D1  |
| `amountCents` | above 0; a place with 0 € has no opening movement  | D3       |
| `toPocketId`  | `null` = the account; otherwise the savings pocket | R10, D3  |
| the rest      | `null`                                             | R18, R22 |

At most one per place.

## Dates of everything else

A movement, a payment and the `nextDate` of an active fixed cost are never before `Settings.startDate` (R18). When I keep my data, the `nextDate` of a fixed cost moves to its first payment from the start date on. Imported history (F11) will be the only exception (D1).

## Start from zero

Deletes movements, cycles, payments, fixed costs, plan versions and savings pockets. Keeps the "Fixed costs" pocket and the settings row.
