# Implementation Plan: F8 · Spending by category

**Branch**: `feat/16-categories` | **Date**: 2026-12-25 | **Spec**: [spec.md](spec.md)

## Summary

`spendingByCategory` exists since #8. F8 adds one function that turns it into an ordered list with a total and the length of each bar, and a new screen that shows it.

## Technical Context

**Language/Version**: TypeScript 6.0 (strict), React 19.3, React Native 0.88

**Primary Dependencies**: Expo SDK 58, Expo Router, expo-sqlite. Nothing new to install: the bars are plain views

**Storage**: SQLite on the device. No migration and nothing new stored

**Testing**: Jest (`jest-expo`) on real SQLite through `node:sqlite`; the real app through `ui-verifier`

**Target Platform**: Android, run in Expo Go; also runs on iOS for testing

**Constraints**: Money is integer cents; no money logic outside `src/domain/`: order, total and proportions included

**Scale/Scope**: 1 new screen and route, 1 link on the first screen

## Constitution Check

Checked before the design and again after it: all pass.

| Principle               | How the plan meets it                                                             |
| ----------------------- | --------------------------------------------------------------------------------- |
| I. Integer cents        | Amounts stay in cents. `share` is a fraction from 0 to 1, only to draw            |
| II. Money in `domain/`  | `cycleSpending` decides the list, its order, the total and the bars               |
| III. Examples are tests | The new detail of R14 has an example, and it is a test                            |
| IV. YAGNI               | No percentages, taps, cycle browser or chart component                            |
| V. Local and private    | No network and no logging. The verifier uses a database of its own                |
| VI. Android first       | Standard React Native views. The agent looks at iOS; the developer checks Android |
| VII. English            | All files and all text in the app                                                 |

## Project Structure

```text
src/
├── app/
│   ├── _layout.tsx               # changed: the new route
│   └── spending.tsx              # new
├── domain/categories.ts          # changed: cycleSpending
└── features/
    ├── home/HomeScreen.tsx       # changed: the link
    └── spending/                 # new: spendingUseCases.ts, SpendingScreen.tsx
```

## Design decisions

- **`share` comes from the domain**: `null` means no bar (0 € or less), so the screen never compares an amount.
- **Before the first salary** the range starts on the start date of the app (R18), which is also the date shown.
- **A tiny bar** gets a minimum width in the style, not in the numbers.
- **The bars are views**, not SVG: they are rectangles, and they follow the width of the screen.

## Order of work

1. R14 in `docs/business-rules.md`, then failing tests, then `cycleSpending`. As in F7, the module already has logic, so the main session writes the tests first instead of `rule-test-writer`.
2. Use case, screen and link, with screen tests.
3. `ui-verifier` on the real app, `constitution-reviewer` and `/code-review high`.
