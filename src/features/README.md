# features/

Screens and components, one folder per feature (e.g. `movements/`, `plan/`, `pockets/`). What two features use goes in `shared/`: form controls, dates, category names, the confirmation dialog and `useFormAction` (one save at a time, and no leaving during it).

- Yes: show data, collect input, read and write through `data/`, ask `domain/` for every money result.
- When one action writes several things, it goes in a use case (e.g. `movements/movementUseCases.ts`) with a single transaction. Only use cases open transactions, because expo-sqlite cannot nest them.
- No: money calculations, even simple ones like `balance - reserved`.
- Route files in `src/app/` stay thin and render screens from here.

## Tests

`movements/movementScreens.test.tsx` and `plan/planScreens.test.tsx` are the examples: the real routes on a real SQLite test database, replacing only `useDb` and the native pieces.

See [docs/architecture.md](../../docs/architecture.md).
