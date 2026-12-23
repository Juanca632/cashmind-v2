# Tasks: F3 · Automatic cycle

**Input**: [spec.md](spec.md), [plan.md](plan.md), [research.md](research.md), [data-model.md](data-model.md), [contracts/functions.md](contracts/functions.md), [quickstart.md](quickstart.md)

**Tests**: required (constitution, principle III). The `domain/` tests are written first by `rule-test-writer`.

**Format**: `[ID] [P?] [Story?] Description`. `[P]` = can run in parallel: different files, no pending dependency.

## Phase 1: Setup

- [x] T001 Write the rule changes of the spec, with their examples, in docs/business-rules.md (R17, D2, D3), and remove the open question on variable fixed costs

## Phase 2: Foundational (blocks every story)

- [x] T002 Add `FixedPayment`, `FixedExpense.paymentDay` and `Movement.fixedPaymentId` to src/domain/types.ts, and the contract of contracts/functions.md with `Not implemented` stubs in src/domain/fixedPayments.ts and src/domain/movementList.ts
- [x] T003 Have `rule-test-writer` write the failing tests (R4, R5, R17, D2, D3), with seeded property tests (the pocket is never negative; the parts add up; the order does not matter), in src/domain/fixedPayments.test.ts and src/domain/movementList.test.ts
- [x] T004 [P] Implement src/domain/fixedPayments.ts
- [x] T005 [P] Implement src/domain/movementList.ts
- [x] T006 Return one transfer per fixed cost from `openCycle`, add `reserveFor`, and remove `fixedCostPayment`, in src/domain/cycles.ts; its examples move to src/domain/fixedPayments.test.ts
- [x] T007 Write migration 2 (data-model.md `FixedPayment.dueDate`, `FixedPayment.plannedCents`, `FixedPayment.amountCents`, `FixedExpense.paymentDay`, `Movement.fixedPaymentId`) in src/data/migrations.ts, with a test in src/data/migrations.test.ts that migrates a database with data of F1 and F2
- [x] T008 Add src/data/fixedPayments.ts and the new columns in src/data/fixedExpenses.ts and src/data/movements.ts, with tests in src/data/repositories.test.ts
- [x] T009 [P] Add `inTransaction` in src/data/transaction.ts, with a test of two at the same time and of one that fails, and use it in every use case

## Phase 3: User Story 1 - My salary sets my fixed costs aside (P1) 🎯

**Goal**: recording a salary sets aside one payment of each fixed cost, and the goal counts it.

**Independent test**: fixed costs of 900 € and 20 %; a salary of 2,000 € → balance 2,000 €, 900 € set aside, goal 400 €.

- [x] T010 [US1] Write failing tests for `recordMovement` with fixed costs (R3, R4, R24, all or nothing) in src/features/movements/movementUseCases.test.ts
- [x] T011 [US1] Save the reserve with the cycle (data-model.md `Movement.cycleId`, `Cycle.fixedReservedCents`, `Cycle.goalCents`) in src/features/movements/movementUseCases.ts
- [x] T012 [US1] Show the money set aside as one row in src/features/movements/MovementsScreen.tsx, the total in src/features/plan/PlanScreen.tsx, and the warning of R24 when saving a salary in src/features/movements/MovementForm.tsx, with screen tests

## Phase 4: User Story 2 - My fixed costs pay themselves (P1)

**Goal**: every payment due is recorded once, on its date, with its money.

**Independent test**: 900 € set aside and rent due on the 5th; open on the 7th → one payment on the 5th and 200 € left; open again → nothing changes.

- [x] T013 [US2] Write failing tests for `payDueFixedCosts` and `settle` (each scenario of the story, a next date moved back, a failure in the middle, SC-001, SC-002) in src/features/cycle/cycleUseCases.test.ts
- [x] T014 [US2] Implement both, with data-model.md `FixedPayment.date`, `FixedPayment.category`, `FixedExpense.nextDate` and `Movement.fixedExpenseId`, in src/features/cycle/cycleUseCases.ts
- [x] T015 [US2] Run it when the app opens, comes back and at midnight in src/features/cycle/AutomaticPayments.tsx, used by `src/app/_layout.tsx`, and reload the screens with src/features/cycle/useLoaded.ts
- [x] T016 [US2] Show each payment as one row, with its name, in src/features/movements/MovementsScreen.tsx, with screen tests that include coming back on another day and a failure when opening

## Phase 5: User Story 3 - The real bill was different (P2)

**Goal**: edit or delete an automatic payment; the difference goes to, or comes from, the free balance.

**Independent test**: a payment of 60 € → 72 € → 50 €: the free balance follows, and nothing stays set aside for it.

- [x] T017 [US3] Write failing tests for `previewPayment`, `editPayment` and `removePayment` (R17, R27, R28) in src/features/cycle/cycleUseCases.test.ts
- [x] T018 [US3] Implement them, with data-model.md `FixedPayment.note`, in src/features/cycle/cycleUseCases.ts
- [x] T019 [US3] Build src/features/cycle/PaymentForm.tsx, rendered by src/app/movements/payment/[id].tsx, with screen tests

## Phase 6: User Story 4 - I correct my salary (P2)

**Goal**: a salary recorded late, edited or deleted leaves everything as if it had been right from the start.

**Independent test**: salary and payments in every order → the same balances.

- [x] T020 [US4] Write failing tests for a late, edited, moved and deleted salary (D2, R18), and a seeded test of SC-003, in src/features/movements/movementUseCases.test.ts
- [x] T021 [US4] Settle after every change to a salary, move its reserve with its date, and refuse to edit a reserve on its own, in src/features/movements/movementUseCases.ts

## Phase 7: User Story 5 - My plan changes during the cycle (P2)

**Goal**: adding, changing or cancelling a fixed cost adjusts what is set aside.

**Independent test**: 900 € → rent to 750 € (950 €) → cancel phone (750 €) → add gym (780 €); the goal does not change.

- [x] T022 [US5] Write failing tests for the plan use cases (paid and not paid this cycle, no cycle, a cycle from before F3, `paymentDay` kept or changed, `previewDue`) in src/features/plan/planUseCases.test.ts
- [x] T023 [US5] Adjust the reserve, pay what is due and settle in src/features/plan/planUseCases.ts
- [x] T024 [US5] Ask to confirm a date in the past in src/features/plan/FixedCostForm.tsx, with screen tests

## Phase 8: Polish

- [x] T025 Read the current Claude Code docs on hooks and add the check before `git commit` to .claude/settings.json; try it with a failing test
- [x] T026 Run `constitution-reviewer` and `/code-review high` on the branch; each real bug gets a failing test before its fix
- [x] T027 [P] Update src/domain/README.md, src/data/README.md, src/features/README.md and docs/agent-workflow.md (roadmap row and lessons log)
- [x] T028 Run lint, typecheck, tests and `npx expo-doctor`, and bundle the app for Android
- [ ] T029 Run quickstart.md on a phone (by the developer). The developer has tested the app in the iOS simulator; the Android phone is still to do

## Dependencies

- Setup → Foundational → US1 → US2 → US3 → US4 → US5 → Polish.
- US3, US4 and US5 only need US2, but they change the same files, so they go in order.
- In Foundational, T004 and T005 can go in parallel after T003, and T009 at any time.

## Implementation strategy

US1 and US2 together are the smallest useful version: money is set aside and goes out by itself. US3 to US5 keep it right when life is not so tidy. The whole test suite runs at the end of each phase.
