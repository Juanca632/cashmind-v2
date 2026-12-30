# Implementation Plan: F11 · Import history

**Branch**: `feat/20-import-history` | **Date**: 2026-12-30 | **Spec**: [spec.md](spec.md)

## Summary

A pure function turns the text of the file into movements or a list of errors. One transaction replaces everything dated before the start date. "Spending" moves between periods that start at each salary.

## Technical Context

**Language/Version**: TypeScript 6.0 (strict), React 19.3, React Native 0.88

**Primary Dependencies**: Expo SDK 58. New: `expo-file-system`, whose `File.pickFileAsync` chooses the file and reads it. It is included in Expo Go. `expo-document-picker` is not needed. The CSV is read by our own code: a library would be more than these five columns need

**Storage**: SQLite on the device. No migration: the history is told apart by its date (D1)

**Testing**: Jest (`jest-expo`) on real SQLite through `node:sqlite`; the real app in the simulator

**Target Platform**: Android, run in Expo Go; also runs on iOS for testing

**Constraints**: Money is integer cents; reading amounts and deciding the periods are in `src/domain/`

**Scale/Scope**: 1 new domain module, 1 changed, 1 new route

## Constitution Check

| Principle               | How the plan meets it                                                            |
| ----------------------- | -------------------------------------------------------------------------------- |
| I. Integer cents        | Amounts are read with `parseEuros`                                               |
| II. Money in `domain/`  | `history.ts` checks the rows; `categories.ts` decides the periods and their sums |
| III. Examples are tests | R21 with its examples, old and new                                               |
| IV. YAGNI               | No export, no deletion on its own, no template made by the app                   |
| V. Local and private    | The file is read on the phone; nothing is sent or logged                         |
| VI. Android first       | The file is chosen with Android's own screen                                     |
| VII. English            | All files and all text in the app                                                |

## Design

- **Where the history could leak.** Balances already ignore it (D1). The lists of movements, the first screen before the first salary, and `lastSalary` (R23) do not: each one gets a failing test first.
- **Periods** come from the dates of all the salaries, not from the stored cycles, because the history opens none.

## Project Structure

```text
src/
├── app/import.tsx                       # new
├── data/movements.ts                    # changed: delete what is before a date
├── domain/
│   ├── history.ts                       # new: read the CSV and check its rows
│   └── categories.ts                    # changed: the periods
└── features/
    ├── history/                         # new: screen, use cases and the file picker
    ├── settings/SettingsScreen.tsx      # changed: the button
    ├── spending/                        # changed: move between periods
    └── {movements,plan}/                # changed: leave the history out
```

## Order of work

1. R21 and the contract. `rule-test-writer` writes the tests of `history.ts`, while the main session closes the leaks.
2. `history.ts` and the periods, then use cases, then screens, each with its tests.
3. The real app in the simulator; `constitution-reviewer`, `/code-review high` and planted bugs.

The roadmap of `docs/agent-workflow.md` has no new agent pattern for this issue.
