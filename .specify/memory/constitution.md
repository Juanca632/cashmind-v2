# CashMind Constitution

CashMind is a personal finance app for Android (Expo / React Native, TypeScript): **save first, spend after.** When the salary arrives, fixed costs are set aside and a savings goal is fixed; the app tells how much can be spent and whether spending is on pace. The money rules are in `docs/business-rules.md`.

## Core Principles

### I. Money Is Integer Cents

Amounts MUST be stored and computed as integer cents of EUR (the only currency). Floating point MUST NOT be used for money. Formatting money for display MUST go through one shared function.

### II. All Money Logic Lives in `src/domain/`

Every money calculation (balances, can spend, goals, pending savings, pace, statistics) MUST be a pure function in `src/domain/`: data in, result out. `src/domain/` MUST NOT import React, Expo (SQLite included) or the other layers; ESLint enforces this. Screens (`src/features/`) and storage (`src/data/`) MUST NOT calculate money. Balances MUST NOT be stored: they are computed from movements. See `docs/architecture.md`.

### III. Every Rule Example Is a Test

Every numeric example in `docs/business-rules.md` MUST be a unit test of `src/domain/`. A new or changed rule MUST come with its example and its test in the same change.

### IV. Keep It Simple (YAGNI)

Build only what the current feature needs. No speculative abstractions, layers, libraries or settings "for later". Anything not in the current issue goes to "Out of scope" in its spec.

### V. Local and Private

All financial data MUST stay on the device (SQLite). No backend, no bank connection, no accounts. Financial data MUST NOT be logged or sent over the network. Android's own backup of app data is allowed.

### VI. Android First

Android is the only release target, and features are designed for it. The app MUST also run on iOS, only so that the developer can test it on a Mac. Publishing on iOS and web are out of scope.

### VII. English in the Repository

All code, comments, docs, specs, commits, PRs and issues MUST be in English.

## Technical Constraints

- Expo SDK 58: Expo APIs change every SDK release, so read the versioned docs for the installed SDK before using them.
- Navigation uses Expo Router; files in `src/app/` are thin routes that render screens from `src/features/`.
- Data lives in `expo-sqlite`. Migrations MUST be numbered and run in a transaction. From v1.0.0 they MUST preserve all existing user data.
- Dates are real calendar dates (`YYYY-MM-DD`); a movement cannot be dated after today (R28).

## Development Workflow

- One GitHub issue per feature = one Spec Kit spec. Specs MUST stay short and list what is out of scope.
- Rules a spec relies on are cited by number (R1–R28); a spec MUST NOT silently change a rule: rule changes update `docs/business-rules.md` in the same PR.
- Tasks MUST be small enough to verify with a test or on the phone.
- Lint, typecheck and tests MUST pass; `main` only accepts pull requests with a green CI.
- The main journeys MUST be run end to end on a real phone or emulator before each release.

## Governance

This constitution takes precedence over other practices. Amending it requires the developer's approval and a version bump (MAJOR: a principle removed or redefined; MINOR: a principle or section added; PATCH: wording). `CLAUDE.md` and `AGENTS.md` hold runtime guidance for agents and MUST stay consistent with it.

**Version**: 2.0.0 | **Ratified**: 2026-12-14 | **Last Amended**: 2026-12-23
