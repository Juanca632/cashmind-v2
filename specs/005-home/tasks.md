# Tasks: F5 · Home

**Input**: [spec.md](spec.md), [plan.md](plan.md), [research.md](research.md), [data-model.md](data-model.md), [contracts/functions.md](contracts/functions.md), [quickstart.md](quickstart.md)

**Tests**: required (constitution, principle III). The `domain/` tests are written first by `rule-test-writer`.

**Format**: `[ID] [P?] [Story?] Description`. `[P]` = can run in parallel: different files, no pending dependency.

## Phase 1: Setup

- [x] T001 [P] Read the database name from `EXPO_PUBLIC_DATABASE_NAME`, with today's name as the default, in src/data/openDatabase.ts

## Phase 2: Foundational (blocks every story)

- [x] T002 Write the contract of contracts/functions.md with `Not implemented` stubs in src/domain/home.ts
- [x] T003 Have `rule-test-writer` write the failing tests (R1, R2, R6, R7, R8, R11, R15, R24) in src/domain/home.test.ts
- [x] T004 Implement src/domain/home.ts
- [x] T005 [P] Take the rows out of src/features/movements/MovementsScreen.tsx into src/features/movements/MovementRows.tsx

## Phase 3: User Story 1 - I see what I can spend (P1) 🎯

**Goal**: the three numbers, with can spend the biggest.

**Independent test**: the base example shows 2,000 €, 700 € and 400 €.

- [x] T006 [US1] Implement `loadHome` in src/features/home/homeUseCases.ts
- [x] T007 [US1] Build src/features/home/HomeScreen.tsx, with the reminder and "Done" of F4, and show it in src/app/index.tsx
- [x] T008 [US1] Write the screen tests of the story in src/features/home/homeScreens.test.tsx

## Phase 4: User Story 2 - I am warned when the numbers are bad (P1)

**Goal**: a negative can spend in red, and a warning when the salary is too low.

**Independent test**: salary 800 €, fixed costs 900 € → −100 €, in red, with the warning.

- [x] T009 [US2] Show `overspent` and `salaryTooLow` in src/features/home/HomeScreen.tsx, with screen tests

## Phase 5: User Story 3 - I see the movements of this cycle (P2)

**Goal**: the first screen lists the current cycle; "All movements" lists everything.

**Independent test**: with two cycles, only the last one is on the first screen.

- [x] T010 [US3] List `rowsOfCycle` in src/features/home/HomeScreen.tsx and everything in src/features/movements/MovementsScreen.tsx, with the route src/app/movements/index.tsx and its title in src/app/\_layout.tsx
- [x] T011 [US3] Go back to the list that opened a payment in src/app/movements/payment/[id].tsx
- [x] T012 [US3] Write the screen tests of the story, and adapt the ones that expect old movements on the first screen, in src/features/

## Phase 6: Polish

- [x] T013 Write `.claude/agents/ui-verifier.md` and run it on the real app; each real bug gets a fix, with a failing test first when a test can show it
- [x] T014 Run `constitution-reviewer` and `/code-review high` on the branch; each real bug gets a failing test before its fix
- [x] T015 [P] Update src/domain/README.md, src/data/README.md, src/features/README.md and docs/agent-workflow.md (roadmap and lessons log)
- [x] T016 Run lint, typecheck, tests and `npx expo-doctor`, and bundle the app for Android and iOS
- [x] T017 Run quickstart.md on the phone or the simulator (by the developer). The developer said that it looks right on 2026-12-24

## Dependencies

- Setup → Foundational → US1 → US2 → US3 → Polish. US2 and US3 change the same screen as US1, so they go in order.
- T001 and T005 can go in parallel with T002–T004.

## Implementation strategy

US1 is the smallest useful version. US2 follows at once: a negative number that looks normal is misleading. The whole test suite runs at the end of each phase.
