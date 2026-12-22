# Research: F2 · Plan

No research subagent: the Expo questions were answered in [F1's research](../001-movements/research.md), and F2 uses the same APIs. These are the open points of the spec, settled by reading the code.

## 1. What already exists

- **Decision**: reuse `checkPlan` and `fixedCostsReserve` (`src/domain/cycles.ts`), `src/data/fixedExpenses.ts` and `src/data/planVersions.ts`.
- **Rationale**: every example of R23 already has a test, including the rounding of the maximum and fixed costs above the salary.
- **Alternatives considered**: moving `checkPlan` to the new `planRules.ts` (a change with no benefit now).

## 2. No salary yet

- **Decision**: save without the 100 % check. `checkPlan` already returns `null` in this case.
- **Rationale**: the first-run flow sets up the plan before recording the salary. Confirmed by the developer on 2026-12-22.
- **Alternatives considered**: asking for a "usual salary" (rejected in planning: one more figure to maintain).

## 3. Which salary is the last one

- **Decision**: the salary movement with the latest date; on the same day, the one recorded last. A pure function in `domain/`.
- **Rationale**: the same criterion as `currentCycle`, so the plan and the cycle always look at the same salary.
- **Alternatives considered**: a query in `data/` (would put a rule in the storage layer).

## 4. Sharing form pieces

- **Decision**: move what both forms use to `src/features/shared/`.
- **Rationale**: F1's review found three navigation bugs in this logic. One copy keeps the fixes and their tests.
- **Alternatives considered**: importing from `features/movements/` (ties the plan to movements); copying.
