# Tasks: F11 · Import history

**Input**: [spec.md](spec.md), [plan.md](plan.md), [contracts/functions.md](contracts/functions.md)

## Phase 1: Foundational

- [ ] T001 Add the details of R21, with examples, to docs/business-rules.md
- [ ] T002 Write the contract of src/domain/history.ts, without logic
- [ ] T003 `rule-test-writer` writes failing tests in src/domain/history.test.ts
- [ ] T004 [P] Leave the history out of the lists, the first screen and the last salary, with failing tests first

## Phase 2: User Stories 1 and 2 - Import, and what is wrong (P1)

- [ ] T005 [US1] Implement src/domain/history.ts
- [ ] T006 [US1] `previewHistory` and `importHistory`, with tests
- [ ] T007 [US1] Install `expo-file-system` and write the file picker
- [ ] T008 [US2] The screen, its route and the button in "Settings"

## Phase 3: User Story 3 - Other cycles (P1)

- [ ] T009 [US3] `spendingPeriods`, with failing tests first
- [ ] T010 [US3] Go back and forward in "Spending"

## Phase 4: Polish

- [ ] T011 Screen tests of the three stories
- [ ] T012 Random files: nothing changes outside the statistics (SC-002), and the periods add up (SC-003)
- [ ] T013 Look at the real app in the simulator, also with large text, and time 1,000 rows
- [ ] T014 `constitution-reviewer` and `/code-review high`; each real bug gets a failing test before its fix
- [ ] T015 Check the tests with planted bugs
- [ ] T016 [P] Explain the file in the README; update docs/agent-workflow.md and the README files of each layer
- [ ] T017 Run lint, typecheck, tests and `npx expo-doctor`, and bundle the app for Android and iOS
- [ ] T018 The developer tries it with a real file
