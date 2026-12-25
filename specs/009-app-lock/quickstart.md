# Quickstart: check F12 · App lock

## Automated

```bash
npm run lint && npm run typecheck && npm test
```

## On your Android phone

It needs a PIN and, better, a fingerprint.

| #   | Do this                                                                | Expect                                                               |
| --- | ---------------------------------------------------------------------- | -------------------------------------------------------------------- |
| 1   | "Settings", at the top of the first screen, and turn "Lock the app" on | It asks for the fingerprint, and then it is on                       |
| 2   | Start writing an expense, leave for 30 s and come back                 | It asks for nothing                                                  |
| 3   | With the same expense half written, leave for 2 min and come back      | Locked, without any amount; after the fingerprint, it is still there |
| 4   | Close the app from the recent apps and open it                         | It asks at once                                                      |
| 5   | Cancel the question                                                    | Still locked; "Unlock" asks again                                    |
| 6   | Unlock with the PIN instead of the fingerprint                         | It opens, and does not ask twice                                     |
| 7   | On the locked screen, use the back button                              | The app closes; nothing is seen                                      |
| 8   | Leave with a question open ("Delete this movement?") for 2 min         | The locked screen covers it                                          |
| 9   | Turn "Lock the app" off                                                | It asks for the fingerprint, and then it never asks again            |
