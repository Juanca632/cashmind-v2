# Research: F3 · Automatic cycle

Checked on 2026-12-23 against the installed packages and real SQLite (`node:sqlite`).

## 1. Identity of a payment

- **Decision**: a `fixed_payments` table, unique by fixed cost and due date. The movements of a payment point to it.
- **Rationale**: a payment can be two expenses (D3), it can be edited, and once deleted it must not come back. None of that fits in the movements alone. SQLite rejects the duplicate itself.
- **Alternatives considered**: a due date column in `movements` (a deleted payment would leave no trace, and the planned amount would be lost).

## 2. Migration

- **Decision**: `CREATE TABLE` plus two `ALTER TABLE ... ADD COLUMN`, in the usual transaction. The day of the month is filled from `next_date`.
- **Rationale**: tried on STRICT tables with foreign keys on: it works, keeps the rows, and the new reference deletes in cascade.
- **Alternatives considered**: rebuilding the tables (needs foreign keys off, more risk to the data).

## 3. Transactions

- **Decision**: a queue per database, in `src/data/transaction.ts`.
- **Rationale**: `withTransactionAsync` runs a plain `BEGIN` (`expo-sqlite/src/SQLiteDatabase.ts`), so a second one that starts meanwhile fails.
- **Alternatives considered**: `withExclusiveTransactionAsync` (opens a connection without foreign keys, see [F1's research](../001-movements/research.md)).

## 4. Knowing that the app is back

- **Decision**: React Native's `AppState`, event `change` to `active`, and a timer until midnight.
- **Rationale**: part of React Native, works in Expo Go.
- **Alternatives considered**: a background task (needs a development build, and nobody sees the result until the app opens).
