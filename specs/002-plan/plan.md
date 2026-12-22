# Implementation Plan: F2 · Plan

**Branch**: `feat/10-plan` | **Date**: 2026-12-22 | **Spec**: [spec.md](spec.md)

## Summary

A plan screen with the fixed costs, their total and weight, and the savings %; and one form to add, edit and cancel a fixed cost. The calculations (`checkPlan`, `fixedCostsReserve`) and the storage already exist: F2 adds validation, use cases and screens.

## Technical Context

**Language/Version**: TypeScript 6.0 (strict), React 19.3, React Native 0.88

**Primary Dependencies**: Expo SDK 58, Expo Router, expo-sqlite, `@expo/ui` (date picker). Nothing new

**Storage**: SQLite on the device. The schema does not change, so there is no new migration

**Testing**: Jest (`jest-expo`); use cases and screens run on real SQLite through `node:sqlite`, as in F1

**Target Platform**: Android, run in Expo Go

**Project Type**: Mobile app, offline

**Performance Goals**: none beyond the spec: a plan has a handful of fixed costs

**Constraints**: Money is integer cents; no money logic outside `src/domain/`; nothing leaves the device

**Scale/Scope**: 3 routes, 2 screens and 1 form

## Constitution Check

Checked before the design and again after it: all pass.

| Principle               | How the plan meets it                                                                                             |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------- |
| I. Integer cents        | Amounts go through `parseEuros` and `formatEuros`; the % is a whole number                                        |
| II. Money in `domain/`  | Total, weight, maximum and warnings come from `domain/`; use cases only connect the layers                        |
| III. Examples are tests | R17, R19, R23 and R24 already have theirs; the new functions get tests first, by `rule-test-writer`               |
| IV. YAGNI               | No dependency and no migration. Only what F1 and F2 both use moves to `shared/`; no visual design work in this PR |
| V. Local and private    | No network and no logging of amounts                                                                              |
| VI. Android only        | No iOS or web code                                                                                                |
| VII. English            | All files and all text in the app                                                                                 |

## Project Structure

### Documentation (this feature)

```text
specs/002-plan/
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
.claude/agents/constitution-reviewer.md   # new: read-only reviewer
src/
├── app/
│   ├── _layout.tsx               # changed: the three plan routes
│   └── plan/
│       ├── index.tsx             # the plan
│       └── fixed/
│           ├── new.tsx           # add a fixed cost
│           └── [id].tsx          # edit and cancel
├── features/shared/              # moved out of movements/, same behavior
│   ├── confirm.ts
│   ├── today.ts                  # with its test
│   ├── labels.ts                 # CATEGORY_LABELS; KIND_LABELS stays in movements/
│   ├── formControls.tsx          # Options, ErrorText, DateField and the form styles
│   └── useFormAction.ts          # one action at a time, and no leaving during a save
├── features/movements/           # changed: imports from shared/, and a "Plan" button on the list
├── features/plan/
│   ├── PlanScreen.tsx            # total, weight, maximum, warnings, savings % and list
│   ├── FixedCostForm.tsx         # shared by add and edit
│   ├── EditFixedCostScreen.tsx   # loads a fixed cost into the form
│   ├── planUseCases.ts
│   └── labels.ts                 # English names of the frequencies
├── domain/
│   └── planRules.ts              # validateFixedCost, parsePercent, lastSalary
└── data/
    └── fixedExpenses.ts          # changed: getFixedExpense
```

**Structure Decision**: the three existing layers. `features/shared/` is new: F2 is the second user of these pieces, and copying the double-tap guard would copy its bugs too.

## Design decisions

### The limit is checked when saving

`saveSavingsPercent` reads the fixed costs and the last salary and runs `checkPlan` in the same transaction as the insert. The screen shows the maximum it returns if the % does not fit. A screen with old data can therefore never save a % over the limit (FR-008).

### Changing the % never touches a cycle

Each new % adds a row to `plan_versions`; `recordMovement` already reads the latest one when a salary is recorded (R19). Saving the same % adds nothing.

### Fixed costs are never blocked

Adding, editing or cancelling one always saves. The plan is checked again on every load, so the warning stays until I fix the % (FR-009).

### Cancelling

Cancelling sets `active` to `false`; the row is kept for history. A form opened on a cancelled fixed cost says that it no longer exists.

### No fixed costs in the cycle yet

`recordMovement` keeps passing an empty list of fixed costs to `openCycle`. F3 passes the real one together with the reserve, so that the goal and the money set aside change at the same time.

### Next payment date

It starts empty, so I choose it on purpose, and it has no minimum or maximum: the first setup needs past dates (R18).

### Order of work

1. Move the shared pieces, with F1's tests green and unchanged except for imports.
2. `domain/`: contract with stubs → tests by `rule-test-writer` → implementation.
3. Use cases, then screens, story by story.

## Agent patterns

- **`constitution-reviewer`** (introduced by this issue): a read-only custom agent that checks the diff against this repo's principles. F2 mixes screens and money rules, where they are easiest to break. It would be the wrong tool for a small or docs-only change. It is tried first on a planted violation, so that an empty report means something.
- **`rule-test-writer`**: reused for `planRules.ts`.
- **`/code-review medium`**: as in F1, for bugs. Comparing what each reviewer finds tells whether both are worth their cost.
- No research subagent: F2 uses no Expo API that F1 did not.
- No parallel agents: use cases and screens depend on each other.

## Risks to check on the phone

- The date dialog accepts past and future dates when the field starts empty.
- The keyboard does not cover the savings % field or its error.
- The three navigation fixes of F1 that are only covered by tests.
