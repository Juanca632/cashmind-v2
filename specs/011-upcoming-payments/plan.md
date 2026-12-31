# Implementation Plan: F10 · Upcoming payments

**Branch**: `feat/19-upcoming-payments` | **Date**: 2026-12-30 | **Spec**: [spec.md](spec.md)

## Summary

One pure function lists the payments of the next 14 days from the fixed costs and the open budgets, and the first screen shows them. Budgets get an optional date, in a new column of `pockets`.

## Technical Context

**Language/Version**: TypeScript 6.0 (strict), React 19.3, React Native 0.88

**Primary Dependencies**: Expo SDK 58, Expo Router, expo-sqlite. Nothing new to install

**Storage**: SQLite on the device. Migration 4 adds `pockets.due_date`: text, a date, `NULL` by default. After it, an older version of the app cannot open the data

**Testing**: Jest (`jest-expo`) on real SQLite through `node:sqlite`; the real app in the simulator

**Target Platform**: Android, run in Expo Go; also runs on iOS for testing

**Constraints**: Money is integer cents; which payments are listed, their order and their amounts are decided in `src/domain/`

**Scale/Scope**: 1 new domain module, 1 migration, no new routes

## Constitution Check

| Principle               | How the plan meets it                                                                        |
| ----------------------- | -------------------------------------------------------------------------------------------- |
| I. Integer cents        | Amounts are copied from the plan or from what the budget holds, and shown with `formatEuros` |
| II. Money in `domain/`  | `upcoming.ts` builds the list. The screen only cuts it to three rows                         |
| III. Examples are tests | R29 and the new detail of R16 have examples, and each one is a test                          |
| IV. YAGNI               | No setting, notifications, total or screen of its own                                        |
| V. Local and private    | No network and no logging                                                                    |
| VI. Android first       | The date uses the same control as the other forms                                            |
| VII. English            | All files and all text in the app                                                            |

## Design

- **Fixed costs** reuse `duePayments`, the same function that pays them, asked about day 14 instead of today. What is announced and what is paid cannot differ (SC-003).
- **Budgets** come from `budgetsSummary`, which already gives the open ones with what they hold.
- **`checkBudget`** also checks the date, and receives today and the date that the budget already has.
- **`DateField`** gets an optional way to clear its value. On iOS it chooses a day as soon as it opens, so without it the date could not be left empty.

## Project Structure

```text
src/
├── data/{migrations,pockets}.ts     # changed: the date of a budget
├── domain/
│   ├── upcoming.ts                  # new
│   ├── budgets.ts                   # changed: the check of the date
│   └── types.ts                     # changed: Pocket.dueDate
└── features/
    ├── home/                        # changed: loadHome; new Upcoming.tsx
    ├── budgets/                     # changed: form, screen and use cases
    ├── shared/AmountRow.tsx         # was pockets/PocketRow.tsx: a line under the name
    └── shared/formControls.tsx      # changed: DateField can be cleared
```

## Order of work

1. R16 and R29 in `docs/business-rules.md`, and the contract. `rule-test-writer` writes the tests of `upcoming.ts` from them, while the main session does the migration.
2. `upcoming.ts` and `checkBudget`, then use cases with their tests, then screens with theirs.
3. The real app in the simulator, also with large text; `constitution-reviewer`, `/code-review high` and planted bugs.

The roadmap of `docs/agent-workflow.md` has no new agent pattern for this issue.
