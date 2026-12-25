# Tasks: F8 · Spending by category

**Input**: [spec.md](spec.md), [plan.md](plan.md), [contracts/functions.md](contracts/functions.md)

## Phase 1: Foundational

- [x] T001 Add the detail of R14, with an example, to docs/business-rules.md
- [x] T002 Write failing tests for `cycleSpending` in src/domain/categories.test.ts
- [x] T003 Implement `cycleSpending` in src/domain/categories.ts

## Phase 2: User Story 1 - I know where my money goes (P1)

- [x] T004 [US1] Implement `loadSpending` in src/features/spending/spendingUseCases.ts
- [x] T005 [US1] Build src/features/spending/SpendingScreen.tsx with its route src/app/spending.tsx, its title in src/app/\_layout.tsx and the link in src/features/home/HomeScreen.tsx
- [x] T006 [US1] Write the screen tests in src/features/spending/spendingScreens.test.tsx

## Phase 3: User Story 2 - The refunds are right (P2)

- [x] T007 [US2] Screen tests for refunds, a category that disappears and one below 0 €

## Phase 4: Polish

- [x] T008 Run `ui-verifier` on the real app
- [x] T009 Run `constitution-reviewer` and `/code-review high`; each real bug gets a failing test before its fix
- [x] T010 Check the tests with planted bugs
- [x] T011 [P] Update src/domain/README.md, src/features/README.md and docs/agent-workflow.md
- [x] T012 Run lint, typecheck, tests and `npx expo-doctor`, and bundle the app for Android and iOS
- [x] T013 Look at the screen with test data in the simulator (by the developer), who approved it on 2026-12-25. Android is still to be checked
