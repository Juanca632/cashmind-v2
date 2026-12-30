# Architecture

CashMind has three layers. The goal: every money rule lives in one place, as pure functions with unit tests, so a screen or the database can change without breaking the math.

```mermaid
flowchart TB
    U(["👤 User"]) <--> F

    subgraph F["📱 src/features/ — SCREENS"]
        F1["Home · Add movement · Plan · Pockets · Categories · First run"]
    end

    subgraph D["🗄️ src/data/ — DATA"]
        D1["SQLite: read and write movements, pockets, fixed costs, cycles, plan, settings"]
    end

    subgraph R["🧠 src/domain/ — MONEY RULES"]
        R1["Pure functions R1–R29: balance, can spend, savings goal, pending savings, pace…"]
    end

    F -- "1. asks for data" --> D
    D -- "2. returns data" --> F
    F -- "3. asks for the calculation" --> R
    R -- "4. returns the result" --> F
    T["✅ Tests (Jest)"] -.-> R
```

## The three rules

1. **`src/features/` (screens)** shows data and collects input. **It never calculates money.**
2. **`src/data/` (data)** reads and writes SQLite. **It does not calculate either.** Balances are never stored: they are computed from movements.
3. **`src/domain/` (rules)** does **all** money calculations with pure functions: data in, result out. **It knows nothing about React, Expo or SQLite**, and does not import `data/` or `features/`. ESLint enforces this (`eslint.config.js`, `DOMAIN_IS_PURE`).

`src/app/` holds the Expo Router route files. They stay thin and render screens from `src/features/`. The four tabs are in `(tabs)/`; everything else opens over them. How it looks and moves is in [design.md](design.md).

## Example

I record a 30 € expense:

1. The screen sends it to `data/`, which saves it.
2. The screen asks `data/` for the movements.
3. `domain/` computes `canSpend(...)` = 670 € (it was 700 €).
4. The screen shows it.

Amounts are always integer cents (`3000`, not `30.00`).
