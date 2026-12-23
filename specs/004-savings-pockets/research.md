# Research: F4 · Savings pockets

Checked on 2026-12-23 against the code of the repo. No open points needed external docs.

## 1. Storage

- **Decision**: no migration.
- **Rationale**: `pockets` already has `type = 'savings'` and `closed_at`; `movements` has `from_pocket_id` and `to_pocket_id`; `cycles` has `savings_done`.
- **Alternatives considered**: a unique index on the names. The check in `domain/` is enough for a single user, and it also ignores capital letters and spaces.

## 2. Automatic payments and savings

- **Decision**: moves to savings have no `cycleId`, `fixedExpenseId` or `fixedPaymentId`.
- **Rationale**: `settle` only reads and rewrites movements with those links, and deleting a salary only deletes those with its `cycleId`. So neither can touch my savings (D2).

## 3. Which cycle a move belongs to

- **Decision**: by its date, with `isInCycle`, as `savedThisCycle` already does.
- **Rationale**: a salary recorded late then places every move in the right cycle by itself.
- **Alternatives considered**: storing the cycle in the move (it would have to be corrected after each change to a salary).

## 4. An expense higher than its pocket

- **Decision**: refuse it, and say how much the pocket holds.
- **Rationale**: approved by the developer. One expense stays one movement, simple to edit and delete.
- **Alternatives considered**: splitting it, as with fixed costs (needs a link between both parts and rules to edit them).
