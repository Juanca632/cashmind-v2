# Contracts: F12 · App lock

## `src/domain/appLock.ts`

- `shouldLock(leftAt, now): boolean`: times in ms. `true` after more than 60,000 ms, or if `now` is before `leftAt`.

## `src/features/lock/phoneUnlock.ts`

- `hasPhoneUnlock(): Promise<boolean>`: `true` if it cannot be known.
- `askForUnlock(): Promise<'passed' | 'cancelled' | 'too_many' | 'no_unlock' | 'failed'>`: never throws.
- `dropQuestion()`: forgets a question without an answer.

## `src/features/lock/AppLock.tsx`

- `AppLock`: around the whole app, inside the database.
- `useAppLock(): { enabled, change(on) }`: `change` asks for the unlock, stores the setting if the answer is `passed`, and returns the answer.

## `src/features/settings/settingsUseCases.ts`

- `setAppLock(db, on)`: changes only that setting.

## Route

- `/settings`: `SettingsScreen`, opened from the header of the first screen.
