# Tasks: F4 · Savings pockets

**Input**: [spec.md](spec.md), [plan.md](plan.md), [research.md](research.md), [data-model.md](data-model.md), [contracts/functions.md](contracts/functions.md), [quickstart.md](quickstart.md)

**Tests**: required (constitution, principle III). The `domain/` tests are written first by `rule-test-writer`.

**Format**: `[ID] [P?] [Story?] Description`. `[P]` = can run in parallel: different files, no pending dependency.

## Phase 1: Setup

- [x] T001 Write the rule changes of the spec, with their examples, in docs/business-rules.md (R10, R11, R26, D3), and remove the open question on closing a savings pocket

## Phase 2: Foundational (blocks every story)

- [x] T002 Write the contract of contracts/functions.md with `Not implemented` stubs in src/domain/savings.ts
- [x] T003 Have `rule-test-writer` write the failing tests (R10, R11, R26, R27, D3), with seeded property tests, in src/domain/savings.test.ts
- [x] T004 Implement src/domain/savings.ts
- [x] T005 [P] Add `getPocket` and `reopenPocket` in src/data/pockets.ts, with tests in src/data/repositories.test.ts
- [x] T006 [P] Count the savings pockets in the golden rule check of `balances`, and refuse a negative one, in src/features/cycle/testing.ts

## Phase 3: User Story 1 - I save money in a pocket (P1) 🎯

**Goal**: create a pocket, move money to it, and see its balance, the total and what is still to save.

**Independent test**: move 250 € of 1,100 € free to Livret A → balance 2,000 €, pocket 250 €, 150 € still to save.

- [x] T007 [US1] Write failing tests for `createPocket`, `changePocketName`, `recordMove` (in), `loadSavings` and `loadPocket` in src/features/savings/savingsUseCases.test.ts
- [x] T008 [US1] Implement them, with data-model.md `Pocket.name`, `Pocket.createdAt` and `Movement.toPocketId`, in src/features/savings/savingsUseCases.ts
- [x] T009 [US1] Build SavingsScreen.tsx, PocketScreen.tsx, PocketForm.tsx and MoveForm.tsx in src/features/savings/, with their routes in src/app/savings/ and src/app/\_layout.tsx
- [x] T010 [US1] Link to Savings and show each move as a row in src/features/movements/MovementsScreen.tsx, with the names from src/features/movements/movementUseCases.ts
- [x] T011 [US1] Write the screen tests of the story in src/features/savings/savingsScreens.test.tsx

## Phase 4: User Story 2 - I take money back (P1)

**Goal**: take money out, and correct or delete any move, without a pocket going below 0.

**Independent test**: save 400 € and take out 300 € → pocket 100 €, 300 € still to save.

- [x] T012 [US2] Write failing tests for `recordMove` (out), `previewChange`, `editMovement` and `removeMovement` for moves (limits, previous cycle, a late or deleted salary) in src/features/savings/savingsUseCases.test.ts
- [x] T013 [US2] Implement them, with data-model.md `Movement.fromPocketId`, in src/features/savings/savingsUseCases.ts and src/features/movements/movementUseCases.ts, and the effect on the free balance in src/features/shared/preview.ts
- [x] T014 [US2] Take out, edit and delete in src/features/savings/MoveForm.tsx, opened from src/features/savings/PocketScreen.tsx and the list of movements, with the reason next to the amount, and screen tests

## Phase 5: User Story 3 - I pay from a pocket (P2)

**Goal**: an expense can come out of a pocket.

**Independent test**: Travel 600 €, flight 450 € → Travel 150 €; free balance and pending unchanged.

- [x] T015 [US3] Write failing tests for expenses with `fromPocketId` (record, edit, change of place, delete, too high) in src/features/movements/movementUseCases.test.ts
- [x] T016 [US3] Implement `findProblem` and check it in every write in src/features/movements/movementUseCases.ts
- [x] T017 [US3] Add "Paid from" to src/features/movements/MovementForm.tsx and the pocket's name to its row in src/features/movements/MovementsScreen.tsx, with screen tests

## Phase 6: User Story 4 - Done for this cycle (P2)

**Goal**: a reminder while something is pending, and a button to stop it for this cycle.

**Independent test**: 150 € pending → "Done" → 0 € pending and the plan still says 20 %; the next salary has its own goal.

- [x] T018 [US4] Write failing tests for `setSavingsDone` (undo, next salary, an edited salary, taking out after "Done", no cycle) in src/features/savings/savingsUseCases.test.ts
- [x] T019 [US4] Implement it, with data-model.md `Cycle.savingsDone`, in src/features/savings/savingsUseCases.ts
- [x] T020 [US4] Show the reminder in src/features/movements/MovementsScreen.tsx and "Undo" in src/features/savings/SavingsScreen.tsx, with screen tests

## Phase 7: User Story 5 - I close a pocket (P3)

**Goal**: closing sends the money to the free balance and keeps the history; it can be reopened.

**Independent test**: 600 € in the pocket, 250 € of this cycle → close → free balance +600 €, 400 € still to save.

- [x] T021 [US5] Write failing tests for `closeSavingsPocket` and `reopenSavingsPocket` (empty, with money, a failure in the middle, name in use, locked movements) in src/features/savings/savingsUseCases.test.ts
- [x] T022 [US5] Implement them, with data-model.md `Pocket.closedAt`, in src/features/savings/savingsUseCases.ts
- [x] T023 [US5] Close with a confirmation, list the closed pockets and reopen them in src/features/savings/PocketScreen.tsx and src/features/savings/SavingsScreen.tsx, with screen tests

## Phase 8: Polish

- [x] T024 Write a seeded test of SC-001 and SC-004 with random moves, payments, corrections, closings and salaries in src/features/savings/savingsUseCases.test.ts
- [x] T025 Run `constitution-reviewer` and `/code-review high` on the branch; each real bug gets a failing test before its fix
- [x] T026 [P] Update README.md if it lists features, src/domain/README.md, src/data/README.md, src/features/README.md and docs/agent-workflow.md (lessons log)
- [x] T027 Run lint, typecheck, tests and `npx expo-doctor`, bundle the app for Android and iOS, and look at the new screens in the simulator that is already open
- [x] T028 Run quickstart.md on the phone or the simulator (by the developer). The developer ran the checks and reported them all as passed on 2026-12-24

## Dependencies

- Setup → Foundational → US1 → US2 → US3 → US4 → US5 → Polish.
- US3, US4 and US5 only need US1, but they change the same files, so they go in order.
- T005 and T006 can go in parallel with T002–T004.

## Implementation strategy

US1 is the smallest useful version: I can save. With US2 the money is mine again, so both should be ready before real use. The whole test suite runs at the end of each phase.
