# Data model: F9 · Budgets

## Migration 3

`movements.budget_id`: nullable reference to `pockets (id)`. Set only on the movements of a budget's payment. Existing rows keep `NULL`.

## What each thing stores

| Fact           | Stored as                                                                                                                                              |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Budget         | A row in `pockets` with type `budget`                                                                                                                  |
| Its amount     | One `transfer` from the free balance to the budget, dated the day I create it                                                                          |
| Its payment    | Up to two `expense` (from the budget, from the free balance) and a `transfer` with what is left, all with `budget_id`, the same date and no other link |
| A cancellation | A `transfer` with everything back to the free balance, dated that day, without `budget_id`                                                             |
| Paid/cancelled | `pockets.closed_at`. A closed budget holds 0 €                                                                                                         |

## States

`open` → pay → `paid` → delete the payment → `open`

`open` → cancel → `cancelled` (final)
