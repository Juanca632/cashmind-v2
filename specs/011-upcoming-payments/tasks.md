# Tasks: F10 · Upcoming payments

**Input**: [spec.md](spec.md), [plan.md](plan.md), [contracts/functions.md](contracts/functions.md)

## Phase 1: Foundational

- [x] T001 Add R29 and the date of R16, with examples, to docs/business-rules.md
- [x] T002 Write the contract of src/domain/upcoming.ts, without logic
- [x] T003 `rule-test-writer` writes failing tests in src/domain/upcoming.test.ts
- [x] T004 [P] Migration 4 and `dueDate` in src/data/migrations.ts and src/data/pockets.ts, with tests

## Phase 2: User Story 1 - The fixed costs that come soon (P1)

- [x] T005 [US1] Implement src/domain/upcoming.ts
- [x] T006 [US1] `upcoming` in `loadHome`, with tests, and src/features/home/Upcoming.tsx

## Phase 3: User Story 2 - A budget with a date (P1)

- [x] T007 [US2] The date in `checkBudget`, `createBudget` and `changeBudget`, with failing tests first
- [x] T008 [US2] The date in the form, the budget's screen and "Pockets"; `DateField` can be cleared

## Phase 4: User Story 3 - What I forgot to pay (P2)

- [x] T009 [US3] "Today" and "Overdue" in the rows of the first screen

## Phase 5: Polish

- [x] T010 Screen tests of the three stories
- [x] T011 Random plans: what is announced is what is paid (SC-003), and dates move no money (SC-004)
- [x] T012 Look at the real app in the simulator, also with large text
- [x] T013 `constitution-reviewer` and `/code-review high`; each real bug gets a failing test before its fix
- [x] T014 Check the tests with planted bugs
- [x] T015 [P] Update docs/agent-workflow.md, the README files and the mentions of "R1–R28" (not the constitution: it needs a new version)
- [x] T016 Run lint, typecheck, tests and `npx expo-doctor`, and bundle the app for Android and iOS
- [ ] T017 The developer tries it
