# features/

Screens and components, one folder per feature (e.g. `movements/`, `plan/`, `savings/`). The design (theme, texts, cards, sheets, questions, messages, motion) is in `ui/`: see [`docs/design.md`](../../docs/design.md). What else two features use goes in `shared/`: form controls, dates, category names and `useFormAction` (one save at a time, and no leaving during it).

- Yes: show data, collect input, read and write through `data/`, ask `domain/` for every money result.
- When one action writes several things, it goes in a use case (e.g. `movements/movementUseCases.ts`) with a single transaction. Only use cases open transactions, with `inTransaction`, because expo-sqlite cannot nest them or run two at once.
- Automatic payments live in `cycle/`. After changing a salary, a payment or what is set aside, a use case calls `settle` in the same transaction.
- Before changing a movement, `movements/movementUseCases.ts` asks `checkChange` (in `domain/`) whether a savings pocket or the free balance would be short. Moves to savings are edited and deleted there too.
- `pockets/` is the screen with everything I set aside myself: the savings pockets (`savings/`) and the budgets (`budgets/`).
- The payment of a budget is stored only as its movements, with `budgetId`. `budgets/budgetUseCases.ts` is the only place that writes them, and correcting a payment writes them again. `movementUseCases.ts` refuses to change them one by one.
- `home/` is the first screen. It shares the rows of `movements/MovementRows.tsx` with the full list, and gets every number and warning from `homeSummary` (in `domain/`). `home/Pace.tsx` draws the pace: the status, the sentence and the points of the chart, from 0 to 1, come from `domain/pace.ts`.
- `home/Upcoming.tsx` lists the upcoming payments (R29). What is in it, its order and what is overdue come from `domain/upcoming.ts`, which asks `duePayments`, the same function that pays the fixed costs.
- Every form is a sheet over the screen that opened it, and closes with `closeSheet`. A link opens it over the tabs.
- `spending/` is the spending by category, inside the Movements tab. The order, the total and the length of each bar come from `cycleSpending` (in `domain/`).
- `lock/` is the app lock (R25). `AppLock` is around the whole app, and `phoneUnlock.ts` is the only file that uses `expo-local-authentication`. `settings/` has the switch.
- `start/` is the first run. `StartProvider` reads the start date before anything shows, and `src/app/_layout.tsx` keeps every other route closed until there is one. Opening balances are only changed there: the movement forms refuse them.
- A form with a date passes `useFirstDate()` (in `shared/`) to `validateMovement` or `validateFixedCost`: nothing is dated before the start date (R18). The use cases check it again.
- Screens load their data with `useLoaded`, which also loads it again after automatic payments and on a new day.
- No: money calculations, even simple ones like `balance - reserved`.
- Route files in `src/app/` stay thin and render screens from here.

## Tests

`home/homeScreens.test.tsx`, `movements/movementScreens.test.tsx`, `plan/planScreens.test.tsx`, `savings/savingsScreens.test.tsx`, `budgets/budgetScreens.test.tsx`, `spending/spendingScreens.test.tsx` and `cycle/cycleScreens.test.tsx` are the examples: the real routes on a real SQLite test database, replacing only `useDb` and the native pieces. `shared/testApp.tsx` opens the app with all its routes, and presses, types and answers questions. `jest.setup.js` turns the animations off. The tests open the app after the setup, with `createStartedDb`; `start/startScreens.test.tsx` tests the setup itself, and `lock/lockScreens.test.tsx` the lock, with a phone that answers when the test says. Fixed costs whose date passes are paid, so tests choose the day (`setToday` in `cycle/testing.ts`) or use dates far in the future.

See [docs/architecture.md](../../docs/architecture.md).
