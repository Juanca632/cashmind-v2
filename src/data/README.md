# data/

Reads and writes the SQLite database: schema, migrations and queries.

- Yes: `insertMovement(...)`, `listMovements(...)`, numbered migrations.
- No: money calculations. Balances are never stored; `domain/` computes them from movements.

See [docs/architecture.md](../../docs/architecture.md).

## Files

| File                | What it does                                                                 |
| ------------------- | ---------------------------------------------------------------------------- |
| `db.ts`             | `Db`: the small database interface every repository uses                     |
| `openDatabase.ts`   | `initDatabase`: enables foreign keys and migrates; `SQLiteProvider` runs it  |
| `useDb.ts`          | The hook that gives screens the database                                     |
| `migrations.ts`     | Numbered migrations and `migrate()`; migration 1 is the first schema         |
| `transaction.ts`    | `inTransaction`: one transaction at a time, for use cases only               |
| `reset.ts`          | `deleteEverything`: back to a new database, only for the first run           |
| `movements.ts`, …   | One repository per entity: plain functions, `db` first, camelCase in and out |
| `testing/nodeDb.ts` | Test-only `Db` on Node's built-in SQLite                                     |

The file is `cashmind-v2.db`, not `cashmind.db`: that is CashMind v1's, and Expo Go can keep both projects' files in the same folder.

To open the app with prepared data and leave yours alone, start a second server with another file name (`ui-verifier` works this way):

```bash
EXPO_PUBLIC_DATABASE_NAME=cashmind-check.db npx expo start --port 8082
```

## Migrations

- `PRAGMA user_version` stores the last migration applied. `migrate()` runs the pending ones in order, each in a transaction.
- **Never edit a migration that is on `main`.** To change the schema, append a new one with the next version number and a test.
- Tables are `STRICT`, and `CHECK` constraints guard the allowed values (integer cents, kinds, categories, dates). The database rejects bad data even if a bug gets past the app.
- Foreign keys are on. Deleting a salary deletes its cycle and the movements the cycle created (D2).
- `pockets.due_date` is the optional date of a budget (R16); no other type can have one.
- `fixed_payments` holds each automatic payment, unique by fixed cost and due date. Its movements are derived from it: only `settle` in `features/cycle/` writes them.

## Tests

expo-sqlite is a native module and does not run under Jest. Repositories depend on the `Db` interface, so the tests run them against **real SQLite** through `node:sqlite` (built into Node 22.5+), on a fresh in-memory database per test:

```ts
/**
 * @jest-environment node
 */
import { createMigratedDb } from './testing/nodeDb';

const db = await createMigratedDb();
```

Node prints an `ExperimentalWarning` for `node:sqlite`; it is harmless. `openDatabase.ts` fails the typecheck if expo-sqlite ever stops matching `Db`.
