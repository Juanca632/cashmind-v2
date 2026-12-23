# Data Model: F4 · Savings pockets

No schema changes. This is how F4 uses the existing tables.

## Pocket (`type = 'savings'`)

| Field       | Rules                                                                                              | Rule |
| ----------- | -------------------------------------------------------------------------------------------------- | ---- |
| `name`      | Required, trimmed. Unique among the open savings pockets, ignoring capital letters. Can be changed | R10  |
| `closedAt`  | `null` = open. Set when it is closed, cleared when it is reopened                                  | R10  |
| `createdAt` | When it was created; pockets are listed in this order                                              |      |

States: open → closed (its balance becomes 0) → open.

## Movement

| What I do             | `kind`     | `fromPocketId` | `toPocketId` | `category` | Rule |
| --------------------- | ---------- | -------------- | ------------ | ---------- | ---- |
| Move money to savings | `transfer` | `null`         | the pocket   | `null`     | R11  |
| Take money out        | `transfer` | the pocket     | `null`       | `null`     | R11  |
| Pay from a pocket     | `expense`  | the pocket     | `null`       | required   | R26  |
| Close with money      | `transfer` | the pocket     | `null`       | `null`     | R10  |

`cycleId`, `fixedExpenseId` and `fixedPaymentId` are always `null` here.

What can be edited:

| Movement               | Amount, date | Note | Category | Paid from |
| ---------------------- | ------------ | ---- | -------- | --------- |
| Move                   | yes          | yes  | —        | no        |
| Expense                | yes          | yes  | yes      | yes       |
| Any of a closed pocket | no           | yes  | yes      | no        |

## Cycle

| Field         | In F4                                                                                | Rule |
| ------------- | ------------------------------------------------------------------------------------ | ---- |
| `savingsDone` | `true` after "Done for this cycle", `false` after undoing it. Only the current cycle | R11  |

## Derived, never stored

- **Balance of a pocket**: `pocketBalance`.
- **Total savings**: the sum of the open savings pockets.
- **Saved and still to save**: `savedThisCycle` and `pendingSavings` of the current cycle.
