# Implementation Plan: F3 · Automatic cycle

**Branch**: `feat/11-automatic-cycle` | **Date**: 2026-12-23 | **Spec**: [spec.md](spec.md)

## Summary

A salary sets aside one payment of each fixed cost, and the app records each payment on its date. The hard part is keeping both right when things are recorded late or corrected. The answer is one pure function, `settlePayments`, that goes through the money set aside and the payments in date order and says where each payment takes its money from. It runs after every change, so the result never depends on the order of recording.

## Technical Context

**Language/Version**: TypeScript 6.0 (strict), React 19.3, React Native 0.88

**Primary Dependencies**: Expo SDK 58, Expo Router, expo-sqlite; `AppState` from React Native. Nothing new to install

**Storage**: SQLite on the device. **Migration 2**: a `fixed_payments` table and two columns

**Testing**: Jest (`jest-expo`) on real SQLite through `node:sqlite`; seeded property tests for the invariants

**Target Platform**: Android, run in Expo Go

**Project Type**: Mobile app, offline

**Performance Goals**: three months of payments recorded in under 2 seconds (SC-004)

**Constraints**: Money is integer cents; no money logic outside `src/domain/`; every automatic step is all or nothing

**Scale/Scope**: 1 new route; changes to the movements list, the plan and both use case files

## Constitution Check

Checked before the design and again after it: all pass.

| Principle               | How the plan meets it                                                                                                        |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| I. Integer cents        | Every new amount is an INTEGER column in a STRICT table                                                                      |
| II. Money in `domain/`  | What to set aside, which payments are due and where each takes its money are pure functions; use cases only store the result |
| III. Examples are tests | The rule changes of the spec are written with their examples first; `rule-test-writer` turns them into tests                 |
| IV. YAGNI               | No notifications, history of plan changes, or background task. One table, because a payment needs an identity                |
| V. Local and private    | No network and no logging of amounts                                                                                         |
| VI. Android only        | No iOS or web code                                                                                                           |
| VII. English            | All files and all text in the app                                                                                            |

Balances are still computed from movements and never stored. Migration 2 keeps all existing data.

## Project Structure

### Documentation (this feature)

```text
specs/003-automatic-cycle/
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
docs/business-rules.md            # changed first: R17, D2, D3 and the open question on variable costs
src/
├── app/
│   ├── _layout.tsx               # changed: AutomaticPayments around the Stack, and the new route
│   └── movements/payment/[id].tsx  # edit or delete an automatic payment
├── domain/
│   ├── fixedPayments.ts          # new: nextPaymentDate, duePayments, settlePayments…
│   ├── movementList.ts           # new: the rows of the list, with payments and money set aside grouped
│   ├── cycles.ts                 # changed: openCycle returns one transfer per fixed cost
│   └── types.ts                  # changed: FixedPayment; FixedExpense.paymentDay; Movement.fixedPaymentId
├── data/
│   ├── migrations.ts             # changed: migration 2
│   ├── fixedPayments.ts          # new repository
│   ├── fixedExpenses.ts, movements.ts   # changed: the new columns
│   └── transaction.ts            # new: one transaction at a time
└── features/
    ├── cycle/
    │   ├── cycleUseCases.ts      # payDueFixedCosts, settle, editPayment, removePayment
    │   ├── AutomaticPayments.tsx # when to look for payments due
    │   └── PaymentForm.tsx
    ├── movements/                # changed: salary sets money aside; the list shows the new rows
    ├── plan/                     # changed: set aside now, adjust the reserve, confirm past dates
    └── cycle/useLoaded.ts        # load on focus and after automatic payments
```

**Structure Decision**: the three existing layers. `features/cycle/` is new because both `movements/` and `plan/` use it.

## Design decisions

### Facts and consequences

Two things are facts and are stored once: the money that each salary sets aside, and each payment with its amount and date. Where a payment takes its money from is a **consequence**. `settle` recalculates it after every change and rewrites only the movements that changed. The alternative, moving money with a new correction for each case (edit, delete, late salary, cancelled cost), needs one rule per case, and each one is a chance to lose a cent.

### One transfer per fixed cost

`openCycle` returns one transfer per fixed cost, all dated on the salary's day and linked to the cycle. Then:

- deleting the salary deletes them (the database already does it, D2), except those of costs added later: they move to the previous cycle, which takes its place;
- a change of plan during the cycle only adds, updates or deletes the transfer of that cost. It is dated on the salary's day, because it corrects what was set aside then;
- the cycle keeps `fixedReservedCents` and its goal as the snapshot of the first day (R13).

The list shows them as a single row.

### Where a payment takes its money

What is set aside is one payment of one fixed cost. In date order, with money set aside before payments on the same day, each payment uses the oldest money set aside for its fixed cost that no earlier payment used:

- the real amount comes out of it, and what is left of it goes back to the free balance;
- anything above it comes from the free balance, never from the money of other fixed costs.

The money that no payment used is the one that follows the plan: it changes with the amount, and goes back to the free balance if the cost is cancelled.

A deleted payment is stored with an amount of 0: its money goes back to the free balance, and its due date stays taken.

The first version used a common pocket. The reviews showed that a second gym payment could then take the rent's money, and that money from an earlier cycle could stay set aside for good.

### Never twice

Three guards: the payment and its next date are saved in one transaction; the database does not accept two payments of the same cost with the same due date; and a due date already paid is skipped, for example if I move the next date back.

### The day of the month

`addOneMonth` alone would turn the 31st into the 28th for good. The fixed cost stores its day, taken from the date I choose. Editing only the name or the amount keeps it.

### When payments are recorded

- **Opening**: before the first screen is shown.
- **Coming back** to the app, and **at midnight** while it is open.
- **After saving a fixed cost**, in the same transaction.

The screens then load their data again, without losing what is typed in a form. If it fails, the app says so and still opens: nothing was saved, and it tries again the next time.

### One transaction at a time

A payment run can now start while a form is saving, and expo-sqlite does not support that. `inTransaction` queues them. Use cases keep being the only ones that open one, and never one inside another.

### Order of work

1. The rules in `docs/business-rules.md`.
2. `domain/`: contract with stubs → tests by `rule-test-writer` → implementation.
3. Migration and repositories.
4. Use cases and screens, story by story.

## Agent patterns

- **Hook** (introduced by this issue): lint, typecheck and tests run by themselves before each `git commit` of a Claude session, and stop it if they fail. They were run by hand in F1 and F2, and take a few seconds. It would be the wrong tool for a slow check, or for one that needs judgement. The current Claude Code docs are read before writing it.
- **`rule-test-writer`** for the new `domain/` modules.
- **`/code-review high`**, not `medium`: this is the money logic that runs without me looking. `constitution-reviewer` as in F2.
- No research subagent: the open points were checked against the installed code and real SQLite ([research.md](research.md)).

## Risks to check on the phone

- Migration 2 on the database that already has the data of F1 and F2.
- Coming back to the app on another day records the payments and refreshes the list.
- A form that is open while payments are recorded keeps what I typed.
