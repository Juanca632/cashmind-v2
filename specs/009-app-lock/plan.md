# Implementation Plan: F12 · App lock

**Branch**: `feat/17-app-lock` | **Date**: 2026-12-25 | **Spec**: [spec.md](spec.md)

## Summary

A component around the whole app decides if it is open, covered or locked, and asks for the phone's unlock with `expo-local-authentication`. A new "Settings" screen turns the lock on and off. The setting is already in the database since #5.

## Technical Context

**Language/Version**: TypeScript 6.0 (strict), React 19.3, React Native 0.88

**Primary Dependencies**: Expo SDK 58, Expo Router, expo-sqlite. New: `expo-local-authentication` (included in Expo Go)

**Storage**: `settings.app_lock`, from migration 1. No migration

**Testing**: Jest (`jest-expo`) on real SQLite, with the phone's unlock replaced; the real app in the simulator; the fingerprint and the PIN on the developer's Android phone

**Target Platform**: Android, run in Expo Go; also runs on iOS for testing

**Constraints**: No amount visible before unlocking (SC-001), and never shut the user out (FR-006)

**Scale/Scope**: 1 new screen, 1 component around the app

## Constitution Check

Checked before the design and again after it: all pass.

| Principle               | How the plan meets it                                                |
| ----------------------- | -------------------------------------------------------------------- |
| I. Integer cents        | No amounts                                                           |
| II. Money in `domain/`  | No money logic. The 60 s rule is a pure function in `domain/`        |
| III. Examples are tests | Each example of R25 is a test                                        |
| IV. YAGNI               | One switch. No own PIN, no choice of time, no list of settings       |
| V. Local and private    | The phone checks the fingerprint; the app only gets yes or no        |
| VI. Android first       | The cover is designed for Android, and the developer checks it there |
| VII. English            | All files and all text in the app                                    |

## Project Structure

```text
app.json                          # changed: the Face ID text of iOS
src/
├── app/
│   ├── _layout.tsx               # changed: AppLock, the new route and its button
│   └── settings.tsx              # new
├── domain/appLock.ts            # new: the 60 s rule
└── features/
    ├── lock/                     # new
    │   ├── phoneUnlock.ts        # the only file that uses expo-local-authentication
    │   ├── AppLock.tsx           # open, covered or locked
    │   └── LockCover.tsx         # what is seen meanwhile
    └── settings/                 # new: SettingsScreen, SettingsButton, settingsUseCases
```

## Design decisions

### Three phases

- **open**: the app.
- **covered**: the app went to the background with the lock on. The cover is asked for when I leave, so that my money is not seen while the app decides.
- **locked**: more than 60 s away. The phone asks by itself, and "Unlock" asks again.

When the app opens from scratch, nothing behind the lock is even created until I unlock. Later, the screens stay under the cover, so I come back to where I was.

### The cover is above everything

- Android: a React Native `Modal`, which is a window of its own. It is above the forms and the dialogs that were open before it. React Native draws nothing while the app is paused, so there is also a plain view: it is added before the first frame when I come back, and the window one or two frames later. A dialog that was open can be seen during those frames.
- iOS: `FullWindowOverlay` of `react-native-screens`. A `Modal` cannot open there while a form is open. System alerts stay above it.

### The phone's question can send the app to the background

On some phones, the PIN is another screen. Passing it opens the app, whatever the order of the events. If I pass, the time there is not an absence: it is measured from the answer, so that leaving at the same moment still counts. If I do not pass, it is: somebody else could cancel it hours later. Cancelling it does not ask again by itself: it would be a loop that I could not leave.

### Questions without an answer

Read in the Android source and in the review: a question asked while the app is away may never be answered. So the app asks only while I am here, and otherwise when I come back. As a last resort, a question that has no answer 2 s after I come back is dropped, and "Unlock" or the switch starts another one.

### When something fails

- The phone has no unlock: the app opens (FR-006).
- The phone cannot say if it has one: it asks anyway, and stays locked if that fails too. An error must not open the app.

## Order of work

1. R25, the rule and the use case, with tests.
2. The lock, then "Settings", with screen tests.
3. The simulator, the two code reviews, and the developer's Android phone.
