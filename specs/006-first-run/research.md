# Research: F6 · First run

Checked on 2026-12-24 against the code of the repo and the docs of Expo.

## 1. Storage

- **Decision**: no migration.
- **Rationale**: `settings.start_date` and the kind `opening` exist since migration 1, and `balances.ts` already leaves out what is before the start date (D1). `savedThisCycle` only counts transfers and the statistics only count expenses and refunds, so an opening balance is neither saving nor spending.

## 2. Showing the setup before anything else

- **Decision**: `Stack.Protected` with `redirectTo="setup"` ([docs](https://docs.expo.dev/router/advanced/protected/)).
- **Rationale**: it closes every route, links included, and removes the setup from the history when the guard changes. `redirectTo` takes a route name since SDK 58.
- **Alternatives considered**: rendering the setup instead of the navigator (our forms need the header's height and the prevention of leaving, which come from it); a redirect in each screen (easy to forget in one).

## 3. Days that cannot be chosen

- **Decision**: `minimumDate` of the date picker already in use, plus the check when saving.
- **Rationale**: the picker supports it on both platforms, but a date can also arrive without it, for example the one a form opens with.

## 4. Leaving the test data behind

- **Decision**: a deletion inside the setup.
- **Rationale**: Expo Go can keep the files of v1 and v2 together (see F1), so clearing its storage could delete the real data of v1.
- **Alternatives considered**: a new database name (leaves the old file behind, and the next change of version would need another one).
