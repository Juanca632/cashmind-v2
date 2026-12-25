# Implementation Plan: F7 · Spending pace

**Branch**: `feat/15-pace` | **Date**: 2026-12-25 | **Spec**: [spec.md](spec.md)

## Summary

`spendingPace` exists since #8. F7 corrects it for a negative can spend and a late salary, adds what the screen needs so that it never compares or scales an amount, and shows the status, the sentence and the chart on the home screen.

## Technical Context

**Language/Version**: TypeScript 6.0 (strict), React 19.3, React Native 0.88

**Primary Dependencies**: Expo SDK 58, Expo Router, expo-sqlite. New: `react-native-svg` (included in Expo Go)

**Storage**: SQLite on the device. No migration and nothing new stored

**Testing**: Jest (`jest-expo`) on real SQLite through `node:sqlite`; the real app through `ui-verifier`

**Target Platform**: Android, run in Expo Go; also runs on iOS for testing

**Constraints**: Money is integer cents; no money logic outside `src/domain/`, comparisons and the scale of the chart included

**Scale/Scope**: 1 changed screen, 1 changed module of `domain/`

## Constitution Check

Checked before the design and again after it: all pass.

| Principle               | How the plan meets it                                                                    |
| ----------------------- | ---------------------------------------------------------------------------------------- |
| I. Integer cents        | Amounts stay in cents. The chart uses fractions from 0 to 1, only to draw                |
| II. Money in `domain/`  | Status, amount per day, its rounding and the scale of the chart come from `pace.ts`      |
| III. Examples are tests | The two new details of R20 have examples, and each one is a test                         |
| IV. YAGNI               | No axes, taps, animation or chart library                                                |
| V. Local and private    | No network and no logging. The verifier uses a database of its own                       |
| VI. Android first       | `react-native-svg` runs in Expo Go. The agent looks at iOS; the developer checks Android |
| VII. English            | All files and all text in the app                                                        |

## Project Structure

```text
src/
├── domain/
│   ├── pace.ts                   # changed: status, allowance, paceChart
│   └── home.ts                   # changed: homePace
└── features/
    ├── colors.ts                 # changed: the three status colors
    ├── cycle/AutomaticPayments.tsx  # changed: screens also reload on a new day
    ├── shared/today.ts           # changed: formatDay
    └── home/
        ├── homeUseCases.ts       # changed: loads the pace
        ├── HomeScreen.tsx        # changed: shows it
        └── Pace.tsx              # new: status, sentence and chart
```

## Design decisions

### The domain decides, the screen words it

`allowance` says which sentence applies (`per_day`, `last_day`, `nothing`, `overspent`, `late`) with the amount already rounded. The screen only turns it into text.

### The chart

- `paceChart` returns points from 0 to 1, so the screen multiplies by a size in pixels and never by an amount.
- Both lines start at 0 € and each day ends at `day / total days`. So the spending is above the line exactly when the status is not green.
- When the salary is late, the time grows up to today and the line goes on flat.
- Spending as a solid line with a soft fill, the steady pace as a dashed one, and no axes, as in v1. Under it: the first date, and the last date with the end of the line.
- The shapes have a key: Android does not always redraw a path that changes in place (seen in v1).

### A new day

Screens already load again after automatic payments. The same signal now also changes when the date does, so home is right at midnight and when I come back the next day.

## Order of work

1. R20 in `docs/business-rules.md`, then failing tests, then `domain/`. The module already has logic, so `rule-test-writer`, which must not see it, does not fit; the main session writes the tests first.
2. Status and sentence, chart, new day, with screen tests.
3. `ui-verifier` on the real app, then `constitution-reviewer` and `/code-review high`.
