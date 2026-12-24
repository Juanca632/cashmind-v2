# Implementation Plan: F6 · First run

**Branch**: `feat/14-first-run` | **Date**: 2026-12-24 | **Spec**: [spec.md](spec.md)

## Summary

The database already has `settings.start_date` and movements of kind `opening`, and every balance already counts from the start date. F6 adds the setup that fills them in, a form to correct the opening balances, and one more check on every date: nothing before the start date.

## Technical Context

**Language/Version**: TypeScript 6.0 (strict), React 19.3, React Native 0.88

**Primary Dependencies**: Expo SDK 58, Expo Router (`Stack.Protected`, new in this app), expo-sqlite. Nothing new to install

**Storage**: SQLite on the device. **No migration**

**Testing**: Jest (`jest-expo`) on real SQLite through `node:sqlite`; the real app through `ui-verifier`

**Target Platform**: Android, run in Expo Go; also runs on iOS for testing

**Project Type**: Mobile app, offline

**Performance Goals**: the setup takes under 2 minutes (SC-001)

**Constraints**: Money is integer cents; no money logic outside `src/domain/`; the setup and "Start from zero" are all or nothing

**Scale/Scope**: 2 new routes; a check in the 4 forms that have a date

## Constitution Check

Checked before the design and again after it: all pass.

| Principle               | How the plan meets it                                                                                 |
| ----------------------- | ----------------------------------------------------------------------------------------------------- |
| I. Integer cents        | Amounts are read by one function of `money.ts`, which also accepts 0, and shown through `formatEuros` |
| II. Money in `domain/`  | The total of the setup, the opening movements, their effect and every check are pure functions        |
| III. Examples are tests | R18 and D1 get their details with examples first; `rule-test-writer` turns them into tests            |
| IV. YAGNI               | No settings screen, no change of start date, no setup progress to store                               |
| V. Local and private    | "Start from zero" only deletes rows of this app's own database                                        |
| VI. Android first       | Native dialogs and calendar already used; also checked in the iOS simulator                           |
| VII. English            | All files and all text in the app                                                                     |

## Project Structure

### Documentation (this feature)

```text
specs/006-first-run/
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
docs/business-rules.md            # changed first: R18 and D1
src/
├── app/
│   ├── _layout.tsx               # changed: the setup guards every other route
│   ├── setup.tsx                 # new
│   └── opening.tsx               # new: correct the opening balances
├── domain/
│   ├── start.ts                  # new: validateOpenings, openingTotal, openingDraft…
│   ├── money.ts                  # changed: read an amount that can be 0
│   ├── movementRules.ts          # changed: a date before the start date is an error
│   └── planRules.ts              # changed: the same, for the next payment
├── data/reset.ts                 # new: delete everything
└── features/
    ├── start/                    # new: StartProvider, SetupScreen, OpeningScreen, OpeningFields, startUseCases.ts
    ├── home/                     # changed: the reminder until the first salary
    ├── plan/                     # changed: the notice until the first salary
    └── movements/, savings/, cycle/   # changed: the first date that can be chosen
```

**Structure Decision**: the three existing layers. `features/start/` is new.

## Design decisions

### The setup guards the app

`StartProvider` reads the start date once, when the app opens, and gives it to the screens. `Stack.Protected` keeps every route closed until there is one, and sends them to `setup`. After saving, the guard opens, the setup leaves the history, and the app shows the plan on top of the home screen: going back ends at home.

### One form for both moments

The setup and "Opening balances" use the same fields: the account, and a list of pockets with a name and an amount. The setup adds the start date. The total comes from `openingTotal`, because a screen must not add amounts.

### An opening balance is one movement per place

An amount above 0 is one `opening` movement dated on the start date; 0 is no movement at all. Saving a correction therefore updates, creates or deletes it. `checkChange` of F4 already refuses to leave a pocket below 0 or to change a closed one, so there is no new rule for that.

An opening balance in a list opens the same form, wherever the list is. The movement form never edits or deletes one.

### Nothing before the start date

`validateMovement` and `validateFixedCost` receive the start date, so the form, which shows the reason, and the use case, which protects the data, use the same check. Today every date is allowed when there is no start date; the setup makes that impossible in the app, and only tests rely on it.

### Until the first salary

The home reminder and the notice of the plan are shown while there is no cycle. Nothing is stored for them, so they also come back if I delete my only salary, which is right: the cycle is incomplete again.

### Start from zero

One transaction deletes every row, except the "Fixed costs" pocket and the settings, which the first migration creates. It refuses to run when there is a start date (FR-014).

### Order of work

1. The rules in `docs/business-rules.md`.
2. `domain/start.ts`: contract with stubs → tests by `rule-test-writer` → implementation. The small changes to existing functions get their tests in the main session.
3. Use cases and screens, story by story.

## Agent patterns

The roadmap has no new pattern for F6. Used again: `rule-test-writer`, the commit hook, `ui-verifier`, `constitution-reviewer` and `/code-review high`, because this feature deletes data and decides every balance.

## Risks to check on the phone

- The app with the developer's test data opens the setup and changes nothing until I choose.
- The keyboard does not cover the last pocket of a long list.
- Android's calendar does not offer the days before the start date.
