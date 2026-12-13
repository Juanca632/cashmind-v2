# domain/

The money rules (R1–R28 in the MVP Plan) as **pure functions**: data in, result out.

- Yes: `canSpend(...)`, `cycleGoal(...)`, `pace(...)`, amounts in integer cents.
- No: React, Expo, SQLite, or imports from `data/` and `features/` (ESLint fails if you try).
- Every numeric example in a rule becomes a unit test here.

See [docs/architecture.md](../../docs/architecture.md).
