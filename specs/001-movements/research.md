# Research: F1 · Movements

Done by a research subagent on 2026-12-19 for Expo SDK 58, from the versioned docs and the installed packages. "To check" means it still has to be confirmed on the phone or in a test.

## 1. Giving the database to the screens

- **Decision**: `SQLiteProvider` from expo-sqlite, with `onInit={initDatabase}` (turns on foreign keys, then migrates), and a small `useDb(): Db` hook around `useSQLiteContext()`.
- **Rationale**: it already handles opening, closing and loading. `useDb` keeps the screens on our `Db` interface, and is the one thing screen tests replace.
- **Alternatives considered**: our own React context (rebuilds the same thing).
- **Keep in mind**:
  - `onInit` must be a function defined outside the component; a new one on each render reopens the database.
  - It renders nothing while opening. An error is thrown during render, so `_layout.tsx` exports an `ErrorBoundary` (to check).
  - `withTransactionAsync` uses a plain `BEGIN`: it cannot be nested, and other queries awaited meanwhile join it.
  - `PRAGMA foreign_keys` does nothing inside a transaction, so it runs before migrating.
  - `withExclusiveTransactionAsync` opens a connection without that pragma, which would break the cascade of D2. Not used.
- **Source**: `node_modules/expo-sqlite/src/hooks.tsx` and `SQLiteDatabase.ts`; [SQLite docs](https://docs.expo.dev/versions/v58.0.0/sdk/sqlite/).

## 2. Refreshing the list

- **Decision**: `useFocusEffect` from `expo-router`, with `useCallback`.
- **Rationale**: runs on the first focus and on every return. It passes the repo's lint rules.
- **Alternatives considered**: `addDatabaseChangeListener` (fires once per row); a state library (YAGNI).

## 3. Date picker

- **Decision**: `@expo/ui`, imported from `@expo/ui/community/datetime-picker`, with `maximumDate` set to today. Installed with `npx expo install`.
- **Rationale**: made by Expo and included in Expo Go.
- **Alternatives considered**: `@react-native-community/datetimepicker` (also in Expo Go; the fallback if `@expo/ui` gives trouble).
- **Keep in mind**: the picker uses local dates. Build `YYYY-MM-DD` from the local year, month and day, **never with `toISOString()`**: in Spain, just after midnight it gives yesterday. R28 is validated again when saving.
- **Source**: [DateTimePicker docs](https://docs.expo.dev/versions/v58.0.0/sdk/ui/drop-in-replacements/datetimepicker/).

## 4. Navigation

- **Decision**: one `Stack` with `index`, `movements/new` and `movements/[id]`; the last two with `presentation: 'modal'`. `router.back()` after saving.
- **Rationale**: the form slides over the list and Android's back gesture closes it.
- **Alternatives considered**: `formSheet` (documented as falling back to modal on Android); React Native's `Modal` (has no route).
- **Source**: [Modals](https://docs.expo.dev/router/advanced/modals/), [typed routes](https://docs.expo.dev/router/reference/typed-routes/).

## 5. Testing screens

- **Decision**: `@testing-library/react-native` 14 and `test-renderer` 1.3, as dev dependencies.
- **Rationale**: Expo Router's own testing tools need version 14. Our SQLite test database also works in the default `jest-expo` environment, so a screen test can use real data by replacing only `useDb`.
- **Alternatives considered**: `react-test-renderer` (replaced by `test-renderer` in version 14); only testing on the phone (bugs in the form would come back unnoticed).
- **Confirmed while building**: `renderRouter` runs the real routes and layout with the SQLite test database. Only the database connection, the date dialog and the alert are replaced.

## 6. The list

- **Decision**: `FlatList`.
- **Rationale**: built in, and only renders the visible rows.
- **Alternatives considered**: `SectionList` (the spec does not group by date); FlashList (only if the phone misses SC-004).

## 7. Money text and keyboard

- **Decision**: our own `formatEuros` and `parseEuros` in `src/domain/money.ts`. Format: `1,970 €`, `12.50 €`, `−10 €`, as in `docs/business-rules.md`.
- **Rationale**: a few lines give the same text on every phone and in the tests.
- **Alternatives considered**: `Intl.NumberFormat` (works in Hermes, but its output depends on the Android version, and no locale we tried gives our format).
- **Keep in mind**:
  - `decimal-pad` accepts comma and dot; which keys are shown depends on the keyboard (to check).
  - Android no longer resizes the window for the keyboard: the form goes in a `KeyboardAvoidingView` with `behavior="padding"` and a `ScrollView` inside. The bottom needs the safe area inset.
- **Source**: [Keyboard handling](https://docs.expo.dev/guides/keyboard-handling/).
