# Tasks: F1 · Movements

**Input**: [spec.md](spec.md), [plan.md](plan.md), [research.md](research.md), [data-model.md](data-model.md), [contracts/functions.md](contracts/functions.md), [quickstart.md](quickstart.md)

**Tests**: required (constitution, principle III). The `domain/` tests are written first by `rule-test-writer`.

**Format**: `[ID] [P?] [Story?] Description`. `[P]` = can run in parallel: different files, no pending dependency.

## Phase 1: Setup

- [x] T001 Install `@expo/ui` with `npx expo install`, and `@testing-library/react-native` 14 and `test-renderer` 1.3 as dev dependencies, in package.json

## Phase 2: Foundational (blocks every story)

- [x] T002 Write the contract of contracts/functions.md with `Not implemented` stubs in src/domain/money.ts and src/domain/movementRules.ts, and add `EARLIEST_DATE` to src/domain/dates.ts
- [x] T003 Have `rule-test-writer` write the failing tests (R1, R22, R27, R28, D3) in src/domain/money.test.ts and src/domain/movementRules.test.ts
- [x] T004 [P] Implement `parseEuros` and `formatEuros` in src/domain/money.ts
- [x] T005 [P] Implement `validateMovement` (data-model.md `Movement.kind`, `Movement.amountCents`, `Movement.date`, `Movement.category`), `balanceEffect` and `isInPreviousCycle` in src/domain/movementRules.ts
- [x] T006 [P] Turn `openDatabase` into `initDatabase` in src/data/openDatabase.ts and add the `useDb` hook in src/data/useDb.ts
- [x] T007 [P] Add the local date helpers, with tests, in src/features/movements/today.ts and src/features/movements/today.test.ts
- [x] T008 [P] Add the English names of kinds and categories in src/features/movements/labels.ts
- [x] T009 Set up `SQLiteProvider`, the `Stack` routes and the `ErrorBoundary` in `src/app/_layout.tsx` (depends on T006)

## Phase 3: User Story 1 - Record an expense and see the balance (P1) 🎯

**Goal**: record an expense and see it in the list, with the balance updated.

**Independent test**: record an expense, close and reopen the app: it is still there and the balance is lower.

- [x] T010 [US1] Write failing tests for `recordMovement` (expense) and `loadMovements` in src/features/movements/movementUseCases.test.ts
- [x] T011 [US1] Implement `recordMovement` and `loadMovements`, with data-model.md `Movement.note`, `Movement.fromPocketId` and `Movement.toPocketId`, in src/features/movements/movementUseCases.ts
- [x] T012 [P] [US1] Build the balance, the list and the empty state in src/features/movements/MovementsScreen.tsx, rendered by src/app/index.tsx
- [x] T013 [US1] Build the form (amount, date, category, note, errors per field, Save disabled while saving) in src/features/movements/MovementForm.tsx, rendered by src/app/movements/new.tsx
- [x] T014 [US1] Test the list and recording an expense on screen in src/features/movements/movementScreens.test.tsx

## Phase 4: User Story 2 - Record income (P1)

**Goal**: record salary, other income and refunds; a salary opens its cycle.

**Independent test**: record a salary and another income: the balance rises by both, and only the salary opens a cycle.

- [x] T015 [US2] Write failing tests for salaries (the cycle, no plan = goal 0 €, all or nothing), other income and refunds in src/features/movements/movementUseCases.test.ts
- [x] T016 [US2] Open the cycle (data-model.md `Cycle.startDate`, `Cycle.savingsPercent`, `Cycle.goalCents`, `Cycle.fixedReservedCents`) in `recordMovement`, in src/features/movements/movementUseCases.ts
- [x] T017 [US2] Add the type selector, and the category only for expenses and refunds, in src/features/movements/MovementForm.tsx, with tests in src/features/movements/movementScreens.test.tsx

## Phase 5: User Story 3 - Correct or delete a movement (P2)

**Goal**: edit and delete, with the effect on the balance when it is in a previous cycle.

**Independent test**: with two cycles, edit an expense in each: only the older one shows the effect and asks to confirm.

- [x] T018 [US3] Let `updateCycle` change data-model.md `Cycle.startDate` in src/data/cycles.ts, with a test in src/data/repositories.test.ts
- [x] T019 [US3] Write failing tests for `previewChange`, `editMovement` and `removeMovement` (R27, D2) in src/features/movements/movementUseCases.test.ts
- [x] T020 [US3] Implement the three use cases, keeping data-model.md `Movement.fixedExpenseId` and `Movement.cycleId`, in src/features/movements/movementUseCases.ts
- [x] T021 [US3] Add edit mode, Delete and the confirmations to src/features/movements/MovementForm.tsx, rendered by src/app/movements/[id].tsx, with tests in src/features/movements/movementScreens.test.tsx

## Phase 6: Polish

- [x] T022 [P] Update src/data/README.md, src/domain/README.md, src/features/README.md and docs/agent-workflow.md (roadmap row and lessons log)
- [x] T023 Run lint, typecheck, tests and `npx expo-doctor`, and bundle the app for Android
- [x] T024 Run quickstart.md on a phone (by the developer, 2026-12-19). SC-004 (1,000 movements) was not measured: check it when there is enough data

## Dependencies

- Setup → Foundational → US1 → US2 → US3 → Polish.
- US2 and US3 extend the use cases and the form of US1, so the stories go in order.
- In Foundational, T004 to T008 can go in parallel after T003. In US1, T012 can go in parallel with T011.

## Implementation strategy

US1 alone already works: record expenses and see the balance. Each later story adds to it without breaking the previous one, and the tests run at the end of each phase.
