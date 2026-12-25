# Research: F7 · Spending pace

- **Decision**: draw with `react-native-svg`, installed with `npx expo install`. **Why**: the SDK 58 docs list it as included in Expo Go, and v1 used it. **Alternatives**: a chart library (far more than two lines need); plain views (no diagonal line).
- **Decision**: the width comes from `useWindowDimensions`. **Why**: the chart is as wide as the screen, and this has no first frame without a chart. **Alternatives**: `onLayout`, as in v1.
- **Decision**: reuse the reload signal of `AutomaticPayments` for a new day. **Why**: it already wakes up at midnight and when the app comes back. **Alternatives**: a second timer in home, which would run at the same moment as the payments and could load before them.
