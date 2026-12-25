# Tasks: F12 · App lock

**Input**: [spec.md](spec.md), [plan.md](plan.md), [contracts/functions.md](contracts/functions.md)

## Phase 1: Setup and foundational

- [x] T001 Install `expo-local-authentication` and add its Face ID text to app.json
- [x] T002 Add the details of R25, with examples, to docs/business-rules.md
- [x] T003 Write `shouldLock` in src/domain/appLock.ts and `askForUnlock` in src/features/lock/phoneUnlock.ts, with tests
- [x] T004 Write `setAppLock` in src/features/settings/settingsUseCases.ts, with tests

## Phase 2: User Story 1 - Only I can see my money (P1)

- [x] T005 [US1] Build src/features/lock/AppLock.tsx and LockCover.tsx, and put them around the app in src/app/\_layout.tsx
- [x] T006 [US1] Write the screen tests in src/features/lock/lockScreens.test.tsx

## Phase 3: User Story 2 - I turn it on and off (P1)

- [x] T007 [US2] Build src/features/settings/SettingsScreen.tsx, its route and its button on the first screen, with screen tests

## Phase 4: User Story 3 - I am never shut out (P2)

- [x] T008 [US3] Screen tests for a phone without an unlock, in the lock and in the settings

## Phase 5: Polish

- [x] T009 Look at the locked screen and the settings in the simulator
- [x] T010 Run `constitution-reviewer` and `/code-review high`; each real bug gets a failing test before its fix
- [x] T011 Check the tests with planted bugs
- [x] T012 [P] Update README.md if needed, src/features/README.md and docs/agent-workflow.md
- [x] T013 Run lint, typecheck, tests and `npx expo-doctor`, and bundle the app for Android and iOS
- [ ] T014 Run quickstart.md on the Android phone (by the developer)
