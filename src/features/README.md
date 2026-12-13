# features/

Screens and components, one folder per feature (e.g. `movements/`, `plan/`, `pockets/`).

- Yes: show data, collect input, read and write through `data/`, ask `domain/` for every money result.
- No: money calculations, even simple ones like `balance - reserved`.
- Route files in `src/app/` stay thin and render screens from here.

See [docs/architecture.md](../../docs/architecture.md).
