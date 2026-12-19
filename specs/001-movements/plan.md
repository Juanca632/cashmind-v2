# Implementation Plan: F1 · Movements

**Branch**: `feat/9-movements` | **Date**: 2026-12-19 | **Spec**: [spec.md](spec.md)

## Summary

The first screens of the app: a list of movements with the total balance on top, and one form to add, edit and delete them. F1 also connects SQLite to the app. Recording a salary opens its cycle in the same transaction, using `openCycle` from #7.

## Technical Context

**Language/Version**: TypeScript 6.0 (strict), React 19.3, React Native 0.88

**Primary Dependencies**: Expo SDK 58, Expo Router, expo-sqlite. New: `@expo/ui` (date picker, included in Expo Go)

**Storage**: SQLite on the device. The schema does not change, so there is no new migration

**Testing**: Jest (`jest-expo`); `data/` and the use cases run on real SQLite through `node:sqlite`. New dev dependencies for screen tests: `@testing-library/react-native` 14 and `test-renderer` 1.3

**Target Platform**: Android, run in Expo Go

**Project Type**: Mobile app, offline

**Performance Goals**: 1,000 movements open in under 1 second (SC-004)

**Constraints**: Money is integer cents; no money logic outside `src/domain/`; nothing leaves the device

**Scale/Scope**: 3 routes, 2 screens

## Constitution Check

Checked before the research and again after the design: all pass.

| Principle               | How the plan meets it                                                                                                     |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| I. Integer cents        | `parseEuros` reads the text straight into cents, without floats; `formatEuros` is the one function that shows money       |
| II. Money in `domain/`  | The balance, the effect of an edit, the goal and the validation are pure functions; the use cases only connect the layers |
| III. Examples are tests | The examples of R1, R12, R27 and R28 get tests, written first by `rule-test-writer`                                       |
| IV. YAGNI               | One runtime dependency; no state library; no transfer, pocket or plan UI                                                  |
| V. Local and private    | No network and no logging of amounts                                                                                      |
| VI. Android only        | No iOS or web code                                                                                                        |
| VII. English            | All files and all text in the app                                                                                         |

## Project Structure

### Documentation (this feature)

```text
specs/001-movements/
├── spec.md
├── plan.md
├── research.md
├── data-model.md
├── contracts/functions.md
├── quickstart.md
└── tasks.md          # created by /speckit-tasks
```

### Source Code (repository root)

```text
src/
├── app/
│   ├── _layout.tsx               # changed: SQLiteProvider + Stack + ErrorBoundary
│   ├── index.tsx                 # changed: renders MovementsScreen
│   └── movements/
│       ├── new.tsx               # add
│       └── [id].tsx              # edit and delete
├── features/colors.ts            # the app's colors
├── features/movements/
│   ├── MovementsScreen.tsx       # balance + list
│   ├── MovementForm.tsx          # shared by add and edit
│   ├── EditMovementScreen.tsx    # loads a movement into the form
│   ├── confirm.ts                # Android's native dialog
│   ├── movementUseCases.ts       # record, edit and delete, each in one transaction
│   ├── labels.ts                 # English names of types and categories
│   └── today.ts                  # JS Date <-> local YYYY-MM-DD
├── domain/
│   ├── money.ts                  # parseEuros, formatEuros
│   ├── movementRules.ts          # validateMovement, balanceEffect, isInPreviousCycle
│   └── dates.ts                  # changed: EARLIEST_DATE
└── data/
    ├── openDatabase.ts           # changed: becomes initDatabase, run by SQLiteProvider
    ├── useDb.ts                  # the only place screens get the database from
    └── cycles.ts                 # changed: a cycle's start date can be updated
```

The logic has its `.test.ts` next to it. `movementScreens.test.tsx` walks through the real routes, form and list on real SQLite.

**Structure Decision**: the three existing layers. The use cases live in `features/` because only that layer may call both `data/` and `domain/`.

## Design decisions

### Saving a salary

`recordMovement` opens one transaction, inserts the salary, asks `openCycle` for the cycle and inserts it. If any step fails, nothing is saved (FR-013). F1 passes an **empty list of fixed costs**, so nothing is set aside; F3 passes the real list.

### Transactions

Only the use cases open a transaction, never a repository. expo-sqlite does not support nesting: an inner transaction fails and rolls back the outer one. The form disables Save and Delete while an operation is running, which also prevents saving twice.

### Confirmations

The form asks the use case layer for a preview (is it in a previous cycle, and what is the effect on the balance?) and shows Android's native dialog with the answer. Nothing is written until I accept.

### Refresh

The list reloads every time it gets the focus, so it is up to date after the form closes.

### Light theme only

`userInterfaceStyle` in `app.json` changes from `automatic` to `light`. With `automatic`, Android could draw light text on our light background. A dark theme is not in any issue yet.

### Order of work

1. `domain/`: contract with stubs → tests by `rule-test-writer` → implementation.
2. `data/` and the use cases, tested on real SQLite.
3. Screens, checked in Expo Go.

## Agent patterns

- **Research subagent** (introduced by this issue): read the Expo docs and the installed source; result in [research.md](research.md).
- **`rule-test-writer`**: reused for the two new `domain/` modules.
- No parallel agents: use cases and screens depend on each other.

## Risks to check on the phone

- The date dialog allows today and not tomorrow.
- The keyboard can type a decimal separator and does not cover the form.
- The list with 1,000 movements meets SC-004.
