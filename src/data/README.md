# data/

Reads and writes the SQLite database: schema, migrations and queries.

- Yes: `insertMovement(...)`, `listMovements(...)`, numbered migrations.
- No: money calculations. Balances are never stored; `domain/` computes them from movements.

See [docs/architecture.md](../../docs/architecture.md).
