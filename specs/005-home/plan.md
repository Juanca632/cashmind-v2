# Implementation Plan: F5 · Home

**Branch**: `feat/13-home` | **Date**: 2026-12-24 | **Spec**: [spec.md](spec.md)

## Summary

Every number of the home screen can already be computed: `freeBalance`, `cycleSavings` and `canSpend` exist since #6, #7 and F4. F5 joins them in one function of `domain/`, rebuilds the first screen around "can spend", and moves the full list of movements to its own screen.

## Technical Context

**Language/Version**: TypeScript 6.0 (strict), React 19.3, React Native 0.88

**Primary Dependencies**: Expo SDK 58, Expo Router, expo-sqlite. Nothing new to install

**Storage**: SQLite on the device. No migration and nothing new stored

**Testing**: Jest (`jest-expo`) on real SQLite through `node:sqlite`; the real app through `ui-verifier`

**Target Platform**: Android, run in Expo Go; also runs on iOS for testing

**Project Type**: Mobile app, offline

**Performance Goals**: can spend is readable without tapping (SC-001)

**Constraints**: Money is integer cents; no money logic outside `src/domain/`, comparisons with 0 included

**Scale/Scope**: 1 rebuilt screen, 1 new route

## Constitution Check

Checked before the design and again after it: all pass.

| Principle               | How the plan meets it                                                                                      |
| ----------------------- | ---------------------------------------------------------------------------------------------------------- |
| I. Integer cents        | Amounts are shown through `formatEuros`                                                                    |
| II. Money in `domain/`  | `homeSummary` decides the numbers, whether can spend is negative and whether the salary is short           |
| III. Examples are tests | No rule changes. The examples of R6, R7, R8, R11, R15 and R24 are tested through `homeSummary`             |
| IV. YAGNI               | No breakdown, chart, cycle browser or card components for later features                                   |
| V. Local and private    | No network and no logging. The verifier uses a database of its own, never the developer's                  |
| VI. Android first       | Standard React Native views. The agent looks at iOS, the only simulator open; the developer checks Android |
| VII. English            | All files and all text in the app                                                                          |

## Project Structure

### Documentation (this feature)

```text
specs/005-home/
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
.claude/agents/ui-verifier.md     # new
src/
├── app/
│   ├── _layout.tsx               # changed: the new route
│   ├── index.tsx                 # changed: HomeScreen
│   └── movements/
│       ├── index.tsx             # new: all movements
│       └── payment/[id].tsx      # changed: goes back to the list that opened it
├── domain/
│   └── home.ts                   # new: homeSummary, rowsOfCycle
├── data/openDatabase.ts          # changed: the name can come from the environment
└── features/
    ├── home/                     # new: homeUseCases.ts, HomeScreen.tsx
    └── movements/
        ├── MovementsScreen.tsx   # changed: only the full list
        └── MovementRows.tsx      # new: the rows, taken out of MovementsScreen
```

**Structure Decision**: the three existing layers. `features/home/` is new and reuses the rows of `movements/`.

## Design decisions

### One function for the three numbers

`homeSummary` returns the balance, can spend, the savings of the cycle and two flags: `overspent` and `salaryTooLow`. The flags are there because a screen must not compare amounts. Everything it needs is already computed elsewhere; it adds no arithmetic of its own.

### The warning uses the cycle, not the plan

`salaryTooLow` compares the salary of the cycle with `fixedReservedCents`, the snapshot that also set its goal (R19). The plan screen already warns about the plan as it is now.

### Screens

- **Home**: can spend first and biggest, then the balance, then "X still to save this cycle" with "Done for this cycle" while something is pending. This line is the reminder of F4 and the third number at the same time, so the amount appears once.
- The numbers are the header of the list and scroll with it. With large text, a fixed header would leave no room for the movements.
- Can spend shrinks to fit one line, so a long amount is never cut.
- **All movements**: the list of F1–F4 without the numbers.
- An automatic payment can now be opened from two lists, so closing its form goes back to the one that opened it, as the other movements already do.

### Order of work

1. `domain/home.ts`: contract with stubs → tests by `rule-test-writer` → implementation.
2. Use case and screens, story by story.
3. `ui-verifier` on the real app, then the two code reviews.

## Agent patterns

- **New: `ui-verifier`.** It opens the real app in the simulator that is already open, with data prepared for each case, and compares the screenshots with the spec. F1 and F3 both had bugs that hundreds of green tests missed and only the real app showed. It is the wrong tool for checking calculations: slower, costlier and less exact than a unit test.
- It works on **a database of its own**, through `EXPO_PUBLIC_DATABASE_NAME` and a second dev server, so it cannot touch the developer's data.
- It cannot tap: nothing installed can. It opens each screen by its link. Taps are covered by the screen tests.
- Used again: `rule-test-writer`, the commit hook, `constitution-reviewer` and `/code-review`.

## Risks to check on the phone

- The three numbers on a small phone with large text.
- The red of a negative amount against the grey of the header.
