# Research: F5 · Home

Checked on 2026-12-24 against the code of the repo and the docs of Expo and Claude Code.

## 1. The numbers

- **Decision**: join `totalBalance`, `freeBalance`, `cycleSavings` and `canSpend`; write no new arithmetic.
- **Rationale**: they are tested with the examples of the rules. `cycleSavings` is `null` before the first salary, which means that nothing is pending.

## 2. Whether the salary covers the fixed costs

- **Decision**: compare the salary's movement with `Cycle.fixedReservedCents`.
- **Rationale**: it is the snapshot that capped the goal (R19, R24). Editing the salary changes its movement, so the warning follows.
- **Alternatives considered**: adding up what is set aside now (it grows when a fixed cost is added during the cycle, and the goal does not follow it).

## 3. A separate database for the UI verifier

- **Decision**: `process.env.EXPO_PUBLIC_DATABASE_NAME`, with today's name as the default.
- **Rationale**: Expo replaces variables with this prefix in the bundle when they are written with dot notation ([docs](https://docs.expo.dev/guides/environment-variables/)). A second dev server can then run the same app on other data.
- **Alternatives considered**: copying the developer's database and putting it back (one failure would lose real data); a second simulator (not allowed: 16 GB of RAM).

## 4. Tapping in the simulator

- **Decision**: open screens with links; do not tap.
- **Rationale**: `simctl` cannot tap, and `idb` and Maestro are not installed. The screen tests already press the buttons.
- **Alternatives considered**: installing Maestro. Worth another look if a bug appears that only a tap on the real app can show.
