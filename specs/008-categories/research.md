# Research: F8 · Spending by category

- **Decision**: bars as plain views with a width in %. **Why**: they are rectangles. **Alternatives**: `react-native-svg`, installed in F7 for diagonal lines, would need the width in pixels.
- **Decision**: extend `src/domain/categories.ts`. **Why**: it holds R14 and R22 already. **Alternatives**: a new module with one function.
