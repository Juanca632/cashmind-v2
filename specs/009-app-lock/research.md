# Research: F12 · App lock

- **Decision**: `expo-local-authentication`, with the phone's PIN as fallback. **Why**: official, in Expo Go (SDK 58 docs), and v1 used it on the developer's phone. **Alternatives**: a PIN of the app (rejected by R25).
- **Decision**: `getEnrolledLevelAsync()` tells if the phone has an unlock. **Why**: it also counts a PIN alone; `isEnrolledAsync()` only counts fingerprint and face.
- **Decision**: only one question at a time. **Why**: read in the Android source of the module, a second call while one is open is answered at once with `app_cancel`.
- **Decision**: the clock of the phone (`Date.now()`) measures the time away. If it went back, the app locks. **Alternatives**: a clock that never goes back; it may stop while the phone sleeps.
- **Decision**: on Android, `AppState` only has `active` and `background` here, sent when the activity pauses. So the cover is asked for as soon as the app is left.
