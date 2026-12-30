# Contracts: F11 · Import history

## `src/domain/history.ts`

- `readHistory(text, startDate)`: `{ movements }` with the drafts, or `{ errors, total }` with the first ten `{ row, problem }`, in order.
- `isHistory(movement, startDate)`: whether it is dated before the start date (D1).

## `src/domain/categories.ts`

- `spendingPeriods(movements, startDate)`: the periods, oldest first. There is always at least one, the current one.
- `cycleSpending`: receives the period to show.

## `src/features/history/`

- `pickHistoryFile()`: the text of the chosen file, or `null` if I cancel. The only code that uses `expo-file-system`.
- `previewHistory(db, text)`: the errors, or how many movements, their dates and how many they replace. Writes nothing.
- `importHistory(db, text)`: replaces the history in one transaction.
