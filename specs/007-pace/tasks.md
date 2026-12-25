# Tasks: F7 · Spending pace

**Input**: [spec.md](spec.md), [plan.md](plan.md), [contracts/functions.md](contracts/functions.md)

## Phase 1: Setup

- [x] T001 Install `react-native-svg` with `npx expo install`

## Phase 2: Foundational

- [x] T002 Add the two details of R20, with examples, to docs/business-rules.md
- [x] T003 Write failing tests in src/domain/pace.test.ts and src/domain/home.test.ts
- [x] T004 Change src/domain/pace.ts and add `homePace` to src/domain/home.ts

## Phase 3: User Story 1 - I know if I am spending too fast (P1)

- [x] T005 [US1] Load the pace in src/features/home/homeUseCases.ts and show status and sentence (src/features/home/Pace.tsx, HomeScreen.tsx, colors.ts, shared/today.ts), with screen tests

## Phase 4: User Story 2 - I see it in a chart (P1)

- [x] T006 [US2] Draw the chart in src/features/home/Pace.tsx, with its text for screen readers and screen tests

## Phase 5: User Story 3 - It tells the truth when things go wrong (P2)

- [x] T007 [US3] Screen tests for overspending, a late salary and a new cycle
- [x] T008 [US3] Reload on a new day in src/features/cycle/AutomaticPayments.tsx, with a failing test first

## Phase 6: Polish

- [x] T009 Run `ui-verifier` on the real app
- [x] T010 Run `constitution-reviewer` and `/code-review high`; each real bug gets a failing test before its fix
- [x] T011 Check the tests with planted bugs
- [x] T012 [P] Update src/domain/README.md, src/features/README.md and docs/agent-workflow.md
- [x] T013 Run lint, typecheck, tests and `npx expo-doctor`, and bundle the app for Android and iOS
- [x] T014 Look at the screen with test data in the simulator (by the developer), who approved it on 2026-12-25. Android is still to be checked
