# Tasks: F2 · Plan

**Input**: [spec.md](spec.md), [plan.md](plan.md), [research.md](research.md), [data-model.md](data-model.md), [contracts/functions.md](contracts/functions.md), [quickstart.md](quickstart.md)

**Tests**: required (constitution, principle III). The `domain/` tests are written first by `rule-test-writer`.

**Format**: `[ID] [P?] [Story?] Description`. `[P]` = can run in parallel: different files, no pending dependency.

## Phase 1: Setup

- [x] T001 Move `confirm.ts`, `today.ts` and `today.test.ts` from src/features/movements/ to src/features/shared/, and `CATEGORY_LABELS` to src/features/shared/labels.ts, updating the imports
- [x] T002 Extract `Options`, `ErrorText`, `DateField` and the form styles to src/features/shared/formControls.tsx, and the save guard to src/features/shared/useFormAction.ts, both used by src/features/movements/MovementForm.tsx. F1's tests pass with no change but imports

## Phase 2: Foundational (blocks every story)

- [x] T003 Write the contract of contracts/functions.md with `Not implemented` stubs in src/domain/planRules.ts
- [x] T004 Have `rule-test-writer` write the failing tests (R17, R18, R22, R23) in src/domain/planRules.test.ts
- [x] T005 Implement `validateFixedCost`, `parsePercent` and `lastSalary` in src/domain/planRules.ts
- [x] T006 [P] Add `getFixedExpense` in src/data/fixedExpenses.ts, with a test in src/data/repositories.test.ts
- [x] T007 [P] Add the English names of the frequencies in src/features/plan/labels.ts

## Phase 3: User Story 1 - Set up my fixed costs (P1) 🎯

**Goal**: add fixed costs and see the list, the total, the weight and the maximum savings %.

**Independent test**: with a salary of 2,000 €, add rent and phone, close and reopen the app: total 900 €, "45 % of your salary", maximum 55 %.

- [x] T008 [US1] Write failing tests for `addFixedCost` and `loadPlan` (with and without a salary, every 4 weeks counts once, invalid input) in src/features/plan/planUseCases.test.ts
- [x] T009 [US1] Implement both, with data-model.md `FixedExpense.name`, `FixedExpense.amountCents`, `FixedExpense.frequency`, `FixedExpense.nextDate`, `FixedExpense.category` and `FixedExpense.active`, in src/features/plan/planUseCases.ts
- [x] T010 [P] [US1] Build the total, the weight, the maximum, the warnings, the list and the empty states in src/features/plan/PlanScreen.tsx, rendered by src/app/plan/index.tsx
- [x] T011 [US1] Build the form (errors per field, empty date, Save disabled while saving) in src/features/plan/FixedCostForm.tsx, rendered by src/app/plan/fixed/new.tsx
- [x] T012 [US1] Add the plan routes to `src/app/_layout.tsx` and a "Plan" button to src/features/movements/MovementsScreen.tsx
- [x] T013 [US1] Test opening the plan, adding a fixed cost, each error, the plan without a salary and a double tap in src/features/plan/planScreens.test.tsx

## Phase 4: User Story 2 - Choose my savings % (P1)

**Goal**: save a savings % within the maximum, which applies from the next cycle.

**Independent test**: with a salary of 2,000 € and fixed costs of 900 €, 60 % is not saved and 20 % is; the current cycle keeps its goal.

- [x] T014 [US2] Write failing tests for `saveSavingsPercent` (R19, R23: over the limit, exactly the limit, 0 % when the fixed costs exceed the salary, no salary, the same % again, existing cycles unchanged, next salary with the new goal) in src/features/plan/planUseCases.test.ts
- [x] T015 [US2] Implement it, with data-model.md `PlanVersion.savingsPercent` and `PlanVersion.createdAt`, in src/features/plan/planUseCases.ts
- [x] T016 [US2] Add the savings % field, its errors and the "from your next salary" note to src/features/plan/PlanScreen.tsx, with tests in src/features/plan/planScreens.test.tsx

## Phase 5: User Story 3 - Correct or cancel a fixed cost (P2)

**Goal**: edit and cancel fixed costs, with a warning when the savings % no longer fits.

**Independent test**: change one amount and cancel another fixed cost: the total, the weight and the maximum are updated.

- [x] T017 [US3] Write failing tests for `findFixedCost`, `editFixedCost` and `cancelFixedCost` (the row is kept, a cancelled one is not found, the % that no longer fits) in src/features/plan/planUseCases.test.ts
- [x] T018 [US3] Implement the three, keeping data-model.md `FixedExpense.active` on an edit, in src/features/plan/planUseCases.ts
- [x] T019 [US3] Add edit mode, Cancel and its confirmation to src/features/plan/FixedCostForm.tsx, loaded by src/features/plan/EditFixedCostScreen.tsx and rendered by src/app/plan/fixed/[id].tsx, with tests (including the 100 % warning) in src/features/plan/planScreens.test.tsx

## Phase 6: Polish

- [x] T020 Read the current Claude Code docs on subagents, write the read-only agent in .claude/agents/constitution-reviewer.md, and check that it finds a planted violation, which is then removed
- [x] T021 Run `constitution-reviewer` and `/code-review medium` on the branch; each real bug gets a failing test before its fix
- [x] T022 [P] Update src/features/README.md, src/domain/README.md and docs/agent-workflow.md (roadmap row and lessons log)
- [x] T023 Run lint, typecheck, tests and `npx expo-doctor`, and bundle the app for Android
- [x] T024 Run quickstart.md on a phone (by the developer, 2026-12-22), including the navigation fixes pending from F1

## Dependencies

- Setup → Foundational → US1 → US2 → US3 → Polish.
- US2 and US3 extend the use cases and the screens of US1, so the stories go in order.
- T006 and T007 can go in parallel with T003 to T005. In US1, T010 can go in parallel with T009.

## Implementation strategy

US1 alone already works: it shows what my fixed costs take from my salary. US2 completes the plan, and US3 lets it change over time. The tests run at the end of each phase.
