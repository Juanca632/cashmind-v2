# Contracts: F7 · Spending pace

## `src/domain/pace.ts`

- `spendingPace(input): Pace`, changed:
  - `status` is `red` while can spend is below 0.
  - `expectedCents` stops growing at `lineEndCents` from the estimated end on.
  - `perDayCents` is `null` when the salary is late or can spend is below 0.
  - new `overspent`: can spend is below 0.
  - new `allowance`: which sentence to show. The first that applies: `late`, `overspent`, `nothing` (not even one cent a day), `last_day`, `per_day`. The last two have `cents`: whole euros rounded down, or cents below 1 €.
- `paceChart(pace): PaceChart`: `spent` and `line` as points from 0 to 1 (`y` grows upwards), and `endDate`, the last day drawn. Amounts below 0 are drawn at 0.

## `src/domain/home.ts`

- `homePace({ cycles, movements, canSpendCents, today }): Pace | null`: the pace of the current cycle. `null` before the first salary, or when the phone's date is before the cycle.

## `src/features/home/homeUseCases.ts`

- `HomeData.pace: { pace, chart } | null`.
