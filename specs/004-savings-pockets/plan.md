# Implementation Plan: F4 · Savings pockets

**Branch**: `feat/12-savings-pockets` | **Date**: 2026-12-23 | **Spec**: [spec.md](spec.md)

## Summary

A pocket is a name; saving is a `transfer` between the free balance and that pocket. The database, the balances and the pending savings already support this since #5, #6 and #7, so F4 is mostly the screens to use them. The new money logic is one check: whether a change (new, edited or deleted) leaves the money it takes from somewhere uncovered. The same check serves moves, expenses paid from a pocket and corrections.

## Technical Context

**Language/Version**: TypeScript 6.0 (strict), React 19.3, React Native 0.88

**Primary Dependencies**: Expo SDK 58, Expo Router, expo-sqlite. Nothing new to install

**Storage**: SQLite on the device. **No migration**: `pockets.closed_at` and `cycles.savings_done` exist since migration 1

**Testing**: Jest (`jest-expo`) on real SQLite through `node:sqlite`; seeded property tests for the invariants

**Target Platform**: Android, run in Expo Go; also runs on iOS for testing

**Project Type**: Mobile app, offline

**Performance Goals**: saving money from the first screen in under 15 seconds (SC-002)

**Constraints**: Money is integer cents; no money logic outside `src/domain/`; closing a pocket is all or nothing

**Scale/Scope**: 5 new routes; changes to the first screen and the movement form

## Constitution Check

Checked before the design and again after it: all pass.

| Principle               | How the plan meets it                                                                                                     |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| I. Integer cents        | Amounts go through `parseEuros` and `formatEuros`, as in F1                                                               |
| II. Money in `domain/`  | Limits, totals, pending savings and the closing move are pure functions; screens only show results. No balance is stored  |
| III. Examples are tests | The rule changes are written with their examples first; `rule-test-writer` turns them into tests                          |
| IV. YAGNI               | No migration, target amounts, moves between pockets or generic pocket screens for budgets (F9 will extract what it needs) |
| V. Local and private    | No network and no logging of amounts                                                                                      |
| VI. Android first       | Native dialogs and controls already used in F1–F3; also checked in the iOS simulator                                      |
| VII. English            | All files and all text in the app                                                                                         |

## Project Structure

### Documentation (this feature)

```text
specs/004-savings-pockets/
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
docs/business-rules.md            # changed first: R10, R11, R26, D3 and the open question on closing
src/
├── app/
│   ├── _layout.tsx               # changed: the new routes
│   └── savings/
│       ├── index.tsx             # pockets, total and the goal of the cycle
│       ├── new.tsx               # create a pocket
│       ├── [id]/index.tsx        # one pocket: balance, movements, actions
│       ├── [id]/edit.tsx         # rename
│       └── [id]/move.tsx         # move money in or out
├── domain/
│   └── savings.ts                # new: checkChange, cycleSavings, pocketSummaries, closingMove…
├── data/
│   ├── pockets.ts                # changed: getPocket, reopenPocket
│   └── cycles.ts                 # unchanged: updateCycle already saves "Done"
└── features/
    ├── savings/                  # new: savingsUseCases.ts, SavingsScreen, PocketScreen, PocketForm, MoveForm
    ├── movements/                # changed: reminder, link to savings, "Paid from", rows of moves
    └── shared/preview.ts         # changed: the effect can be on the free balance
```

**Structure Decision**: the three existing layers. `features/savings/` is new; `movements/` keeps the expense form.

## Design decisions

### One check for every change

`checkChange(before, after)` compares each place before and after the change. It refuses the change when:

- it touches the money of a **closed pocket**;
- a **savings pocket** loses money and ends below 0;
- a **move** makes the free balance lose money and end below 0.

New movement: `before` is `null`. Deletion: `after` is `null`. This covers taking out too much, paying too much, lowering an old move that was already spent, and undoing a move, without one rule per case. Only places that **lose** money are checked, so a free balance that is already negative never blocks a correction that improves it. An expense from the free balance is never blocked: it already happened.

The form asks first, to show the reason next to the amount. The use case checks again inside its transaction, so a screen bug cannot save bad data.

### What is still to save

`cycleSavings` joins the existing `savedThisCycle` and `pendingSavings` for the current cycle; the reminder is shown while something is pending. Nothing new is stored: "Done" is the `savingsDone` flag of the cycle, and undoing it puts it back to `false`. A new salary opens a cycle with the flag off, so the reminder comes back by itself.

### Closing and reopening

Closing records a normal move with everything the pocket holds, dated today, and sets `closedAt`, in one transaction. Because it is a normal move, R11 already counts it as taking out savings. Reopening only clears `closedAt`; the closing move stays in the history and can then be deleted to put the money back.

### Screens

- **First screen**: a "Savings" link next to "Plan", and the reminder with its "Done for this cycle" button. F5 will redesign this screen, so it stays small.
- **Savings**: goal, saved and still to save; the total; open pockets; closed pockets below. "Undo" appears here after "Done".
- **Movement form**: "Paid from" only appears for expenses and when there is an open savings pocket, so nothing changes for someone without pockets.
- **Moves** open their own form from `/movements/[id]`, like any other movement, with the direction and the pocket fixed. The list says "Moved to Travel" or "Taken from Travel", without a sign, because the balance does not change.

### Order of work

1. The rules in `docs/business-rules.md`.
2. `domain/savings.ts`: contract with stubs → tests by `rule-test-writer` → implementation.
3. Repositories, use cases and screens, story by story.

## Agent patterns

The roadmap has no new pattern for F4, and none is needed. The ones that earned their place are used again:

- **`rule-test-writer`** for `domain/savings.ts`. The lesson of F3 was that these tests do not question the contract, so the property tests check the invariants of the spec (SC-001) through the use cases, not only the functions.
- **The commit hook**.
- **`constitution-reviewer`** and **`/code-review high`**: every correction of the past passes through this check.

## Risks to check on the phone

- The database with the data of F3 opens, and its numbers do not change.
- The first screen with the reminder still fits on a small phone.
- The iOS simulator and Android both show the new forms below the header.
