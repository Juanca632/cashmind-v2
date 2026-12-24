# Tasks: F6 · First run

**Input**: [spec.md](spec.md), [plan.md](plan.md), [research.md](research.md), [data-model.md](data-model.md), [contracts/functions.md](contracts/functions.md), [quickstart.md](quickstart.md)

**Tests**: required (constitution, principle III). The `domain/start.ts` tests are written first by `rule-test-writer`.

**Format**: `[ID] [P?] [Story?] Description`. `[P]` = can run in parallel: different files, no pending dependency.

## Phase 1: Setup

- [x] T001 Write the rule changes of the spec, with their examples, in docs/business-rules.md (R18, D1)

## Phase 2: Foundational (blocks every story)

- [x] T002 Write the contract of contracts/functions.md with `Not implemented` stubs in src/domain/start.ts
- [x] T003 Have `rule-test-writer` write the failing tests (R1, R9, R10, R11, R18, D1, D3) in src/domain/start.test.ts
- [x] T004 Implement src/domain/start.ts
- [x] T005 [P] Add `parseEurosOrZero` in src/domain/money.ts and the start date to `validateMovement` and `validateFixedCost` in src/domain/movementRules.ts and src/domain/planRules.ts, with tests
- [x] T006 [P] Add `deleteEverything` in src/data/reset.ts, with tests in src/data/repositories.test.ts

## Phase 3: User Story 1 - I start with my real money (P1) 🎯

**Goal**: the setup saves the start date and the opening balances.

**Independent test**: 500 € and Livret A 600 € → balance 1,100 €, can spend 500 €.

- [x] T007 [US1] Write failing tests for `loadSetup` and `saveStart` in src/features/start/startUseCases.test.ts
- [x] T008 [US1] Implement them, with data-model.md `Settings.startDate`, `Movement.date`, `Movement.amountCents` and `Movement.toPocketId`, in src/features/start/startUseCases.ts
- [x] T009 [US1] Build StartProvider.tsx, OpeningFields.tsx and SetupScreen.tsx in src/features/start/, with src/app/setup.tsx and the guard in src/app/\_layout.tsx
- [x] T010 [US1] Write the screen tests of the story in src/features/start/startScreens.test.tsx, and give a start date to the existing screen tests

## Phase 4: User Story 2 - My current cycle is complete (P1)

**Goal**: plan, reminder and no dates before the start.

**Independent test**: the example gives 2,100 €, 1,100 € and 400 €, with a single rent payment.

- [x] T011 [US2] Check the start date in every use case that saves a date, in src/features/movements/, src/features/savings/, src/features/cycle/ and src/features/plan/, with failing tests first
- [x] T012 [US2] Say it in their four forms, and do not offer those days in `DateField` of src/features/shared/formControls.tsx
- [x] T013 [US2] Show the notice in src/features/plan/PlanScreen.tsx and the reminder in src/features/home/HomeScreen.tsx, with screen tests

## Phase 5: User Story 3 - I correct an opening balance (P2)

**Goal**: change the amounts or add a pocket, seeing the effect.

**Independent test**: 500 € → 520 €: balance and can spend +20 €.

- [x] T014 [US3] Write failing tests for `loadOpenings`, `previewOpenings` and `saveOpenings` in src/features/start/startUseCases.test.ts, and implement them
- [x] T015 [US3] Build src/features/start/OpeningScreen.tsx with src/app/opening.tsx, opened from "All movements" and from the rows, with screen tests

## Phase 6: User Story 4 - I leave my test data behind (P2)

**Goal**: start from zero or keep my data.

**Independent test**: after confirming, nothing of the test data is left.

- [x] T016 [US4] Write failing tests for `startFromZero` in src/features/start/startUseCases.test.ts, and implement it
- [x] T017 [US4] Ask in src/features/start/SetupScreen.tsx, with screen tests

## Phase 7: Polish

- [x] T018 Write a seeded test of SC-003 and SC-004 in src/features/start/startUseCases.test.ts
- [x] T019 Run `ui-verifier`, `constitution-reviewer` and `/code-review high`; each real bug gets a failing test before its fix when a test can show it
- [x] T020 [P] Update src/domain/README.md, src/data/README.md, src/features/README.md and docs/agent-workflow.md
- [x] T021 Run lint, typecheck, tests and `npx expo-doctor`, and bundle the app for Android and iOS
- [x] T022 Run quickstart.md on the phone or the simulator (by the developer)

## Dependencies

- Setup → Foundational → US1 → US2 → US3 → US4 → Polish.
- T005 and T006 can go in parallel with T002–T004.

## Implementation strategy

US1 with US2 is the smallest version that I can really use. The whole test suite runs at the end of each phase.
