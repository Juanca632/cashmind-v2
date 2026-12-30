# domain/

The money rules (R1–R29 in the MVP Plan) as **pure functions**: data in, result out.

- Yes: `canSpend(...)`, `cycleGoal(...)`, `pace(...)`, amounts in integer cents.
- No: React, Expo, SQLite, or imports from `data/` and `features/` (ESLint fails if you try).
- Every numeric example in a rule becomes a unit test here.

See [docs/architecture.md](../../docs/architecture.md).

## Modules

| File               | What it computes                                                                         | Rules                                        |
| ------------------ | ---------------------------------------------------------------------------------------- | -------------------------------------------- |
| `types.ts`         | Shared types, no logic                                                                   | —                                            |
| `dates.ts`         | Date helpers (`addDays`, `addOneMonth`, `daysBetween`, `isInCycle`)                      | R2                                           |
| `balances.ts`      | Total, free and pocket balances; can spend                                               | R1, R6, R8, R9, D1, D3                       |
| `cycles.ts`        | Open a cycle, fixed costs reserve, goal, pending savings, plan check                     | R2–R5, R11, R13, R17, R19, R23, R24, R26, D2 |
| `pace.ts`          | Spending pace chart, 🟢🟡🔴 status, "~X € a day"                                         | R20, R22                                     |
| `categories.ts`    | Spending by category: the list of the cycle, its total and its bars                      | R14, R22                                     |
| `money.ts`         | Read euros typed by the user and show cents as text                                      | —                                            |
| `movementRules.ts` | What can be saved, the effect of a correction, the current cycle                         | R12, R18, R22, R27, R28, D3                  |
| `fixedPayments.ts` | When fixed costs are due and where each payment takes its money from                     | R5, R17, D2, D3                              |
| `movementList.ts`  | The rows of the list: payments and money set aside, grouped                              | R4, D3                                       |
| `savings.ts`       | Savings pockets: limits of a change, totals, what is still to save, names                | R10, R11, R26, R27, D3                       |
| `budgets.ts`       | Budgets: the most each one can hold, how its payment is split, what a correction changes | R16, R27, D1, D3                             |
| `upcoming.ts`      | The payments of the next 14 days: fixed costs and budgets with a date                    | R16, R17, R29                                |
| `home.ts`          | The first screen: its three numbers, its warnings, the pace and the rows of the cycle    | R1, R2, R6, R8, R11, R15, R20, R24           |
| `start.ts`         | The first run: start date, opening balances, their total and effect                      | R1, R10, R18, R27, R28, D1, D3               |
| `planRules.ts`     | What a fixed cost needs, the savings % as typed, the last salary                         | R17, R18, R22, R23                           |
| `appLock.ts`       | Whether the app locks when I come back                                                   | R25                                          |
