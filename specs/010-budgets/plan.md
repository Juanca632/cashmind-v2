# Implementation Plan: F9 · Budgets

**Branch**: `feat/18-budgets` | **Date**: 2026-12-26 | **Spec**: [spec.md](spec.md)

## Summary

A budget is a pocket of type `budget`, which exists since the first migration. F9 adds what goes in and out of it: one transfer that sets the money aside, and one payment (or a cancellation) that closes it. "Savings" becomes "Pockets", with both kinds of pocket.

## Technical Context

**Language/Version**: TypeScript 6.0 (strict), React 19.3, React Native 0.88

**Primary Dependencies**: Expo SDK 58, Expo Router, expo-sqlite. Nothing new to install

**Storage**: SQLite on the device. Migration 3 adds one column to `movements`; see [data-model.md](data-model.md)

**Testing**: Jest (`jest-expo`) on real SQLite through `node:sqlite`; the real app in the simulator

**Target Platform**: Android, run in Expo Go; also runs on iOS for testing

**Constraints**: Money is integer cents; no money logic outside `src/domain/`: limits, splits and effects included

**Scale/Scope**: 1 new domain module, 1 migration, 5 new routes, 1 renamed screen

## Constitution Check

Checked before the design and again after it: all pass.

| Principle               | How the plan meets it                                                                    |
| ----------------------- | ---------------------------------------------------------------------------------------- |
| I. Integer cents        | Amounts stay in cents, read and shown with the shared functions                          |
| II. Money in `domain/`  | `budgets.ts` decides the limit, the split of a payment and its effect. No balance stored |
| III. Examples are tests | The new details of R16 have examples, and each one is a test                             |
| IV. YAGNI               | No dates, history, partial payments or budgets in "Paid from"                            |
| V. Local and private    | No network and no logging. The check in the simulator uses a database of its own         |
| VI. Android first       | The same form controls as the other features                                             |
| VII. English            | All files and all text in the app                                                        |

## Project Structure

```text
src/
├── app/
│   ├── _layout.tsx                  # changed: the new routes
│   ├── pockets.tsx                  # new, replaces savings/index.tsx
│   └── budgets/                     # new: new, [id]/index, [id]/edit, [id]/pay, [id]/payment
├── data/{migrations,movements}.ts   # changed: movements.budget_id
├── domain/
│   ├── budgets.ts                   # new
│   ├── fixedPayments.ts             # changed: shares how a payment is split (D3)
│   └── movementList.ts              # changed: one row per budget payment
└── features/
    ├── budgets/                     # new: use cases, section, screen and forms
    ├── pockets/PocketsScreen.tsx    # new: savings and budgets
    ├── savings/SavingsSection.tsx   # was SavingsScreen.tsx
    ├── movements/                   # changed: rows, and budget movements cannot be edited there
    └── home/HomeScreen.tsx          # changed: the link
```

## Order of work

1. R16 in `docs/business-rules.md` and the contract. `rule-test-writer` writes the tests of `budgets.ts`, a module without logic yet, while the main session does the migration and the lists.
2. `budgets.ts`, then use cases with their tests, then screens with theirs.
3. The real app in the simulator, `constitution-reviewer`, `/code-review high` and planted bugs.
