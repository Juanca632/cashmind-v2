# Tasks: F9 · Budgets

**Input**: [spec.md](spec.md), [plan.md](plan.md), [data-model.md](data-model.md), [contracts/functions.md](contracts/functions.md)

## Phase 1: Foundational

- [x] T001 Add the details of R16, with examples, to docs/business-rules.md
- [x] T002 Write the contract of src/domain/budgets.ts, without logic
- [x] T003 `rule-test-writer` writes failing tests in src/domain/budgets.test.ts
- [x] T004 [P] Migration 3 and `budgetId` in src/data/migrations.ts and src/data/movements.ts, with tests
- [x] T005 Implement src/domain/budgets.ts, sharing the split of D3 with src/domain/fixedPayments.ts
- [x] T006 One row per budget payment in src/domain/movementList.ts, with failing tests first

## Phase 2: User Story 1 - I set money aside (P1)

- [x] T007 [US1] `loadBudgets` and `createBudget` in src/features/budgets/budgetUseCases.ts, with tests
- [x] T008 [US1] The "Pockets" screen, the form of a budget, their routes and the link on the first screen

## Phase 3: User Story 2 - I pay it (P1)

- [x] T009 [US2] `payBudget`, with tests
- [x] T010 [US2] The budget's screen, the payment form and the rows of src/features/movements/MovementRows.tsx

## Phase 4: User Story 3 - My plans change (P2)

- [x] T011 [US3] `changeBudget` and `cancelBudget`, with tests, and their buttons

## Phase 5: User Story 4 - I correct a payment (P2)

- [x] T012 [US4] `previewBudgetPayment`, `editBudgetPayment` and `removeBudgetPayment`, with tests, and the form that uses them
- [x] T013 [US4] src/features/movements/movementUseCases.ts refuses to change the movements of a budget

## Phase 6: Polish

- [x] T014 Screen tests of the four stories in src/features/budgets/budgetScreens.test.tsx
- [x] T015 Random sequences of everything a budget can do keep R9, with no negative budget (SC-001, SC-004)
- [x] T016 Look at the real app in the simulator, also with large text
- [x] T017 `constitution-reviewer` and `/code-review high`; each real bug gets a failing test before its fix
- [x] T018 Check the tests with planted bugs
- [x] T019 [P] Update docs/agent-workflow.md and the README files of src/domain, src/data and src/features
- [x] T020 Run lint, typecheck, tests and `npx expo-doctor`, and bundle the app for Android and iOS
- [x] T021 The developer tries it
