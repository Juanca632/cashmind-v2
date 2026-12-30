# Feature Specification: F11 · Import history

**Feature Branch**: `feat/20-import-history`

**Created**: 2026-12-30

**Status**: Postponed on 2026-12-30: the design of the app goes first. Not approved yet, and nothing is built

**Input**: Issue #20: "Import past months (before the start date) from a hand-filled CSV, for statistics only."

**Rules** (`docs/business-rules.md`): R2, R14, R18, R21, R22, R23, D1

In the examples, the start date is 4 Dec 2026.

## User Scenarios & Testing _(mandatory)_

### User Story 1 - I import my old months (Priority: P1)

I fill in a spreadsheet with my months of CashMind v1, save it as CSV on my phone and import it from "Settings".

**Why this priority**: Without it I would have to type every old expense, and the app does not even allow it (R18).

**Independent Test**: Import 85 rows from November: the app says how many it is going to import and from which dates, and after accepting, the balance and can spend are the same.

**Acceptance Scenarios**:

1. **Given** a file with 85 right rows from November, **When** I choose it, **Then** the app tells me "85 movements, from 1 Nov to 30 Nov 2026" and asks me to confirm.
2. **Given** that question, **When** I accept, **Then** they are saved, and the balance, can spend, what is still to save, the pace and my pockets do not change (D1).
3. **Given** that question, or the list of files, **When** I cancel, **Then** nothing changes.
4. **Given** a history already imported, **When** I import another file, **Then** the app warns that it replaces the 85 movements that I have, and after accepting only the new ones are left.

---

### User Story 2 - I find out what is wrong in my file (Priority: P1)

I filled it in by hand, so there will be mistakes. The app tells me where they are and I correct them in the spreadsheet.

**Why this priority**: Without it, a single typo would leave me not knowing what to do with 85 rows.

**Independent Test**: Import a file with a row dated 6 Dec and another with an unknown category: nothing is imported, and both rows are listed with their number and reason.

**Acceptance Scenarios**:

1. **Given** a file whose row 12 is dated 6 Dec, **When** I choose it, **Then** I see "Row 12: the date must be before 4 Dec 2026", and nothing is imported (R21).
2. **Given** several wrong rows, **When** I choose the file, **Then** I see the first ten, in order, and how many there are in total.
3. **Given** a previous history, **When** the new file has a mistake, **Then** the previous history stays.

---

### User Story 3 - I see what I spent in other cycles (Priority: P1)

In "Spending" I go back one cycle at a time, up to the oldest one I imported.

**Why this priority**: Today that screen shows only the current cycle, so the history would be imported and never seen.

**Independent Test**: Import a salary of 25 Oct and another of 25 Nov with expenses: from the current cycle I go back to "25 Oct – 24 Nov" and see its spending by category.

**Acceptance Scenarios**:

1. **Given** that history, **When** I open "Spending", **Then** I see the current cycle, as today, and can go back.
2. **Given** the same, **When** I go back, **Then** I see the dates of that cycle, its total and its categories; and I can come forward again.
3. **Given** imported expenses before the oldest salary, **When** I go back to the end, **Then** they are together in a first period, from the first of them to the day before that salary.
4. **Given** no history and a single cycle, **When** I open "Spending", **Then** it looks as it does today, without buttons to move.

### Edge Cases

- **A spreadsheet in Spanish or French**: it saves the CSV with `;` between columns and a comma in the amounts (`12,50`). Both forms are read.
- **Text in quotes, with commas or line breaks inside, accents, empty rows at the end**: they are read well.
- **The columns are in another order**: accepted; they are found by their name. A missing or repeated column is an error of row 1, and so is an unknown one.
- **Capital letters, or "Eating out" instead of `eating_out`**: accepted.
- **A file without rows, or that is not a CSV**: nothing is imported, and the app says so. It does not delete the history that I had.
- **An expense without category, or a salary with one**: an error of that row (R22).
- **Two identical rows**: both are imported. Two equal coffees on the same day are possible.
- **The last imported salary (25 Nov) is the one of the cycle in which I start (4 Dec)**: its cycle goes on until my next salary, so its spending joins what I imported and what I recorded.
- **An old amount is higher than any balance**: it does not matter, there are no balances in the history.

## Requirements _(mandatory)_

### Functional Requirements

**The file**

- **FR-001**: The columns MUST be `date`, `type`, `amount`, `category` and `note`, named in the first row. `note` is optional, as a column and in each row.
- **FR-002**: `date` MUST be a real date (`YYYY-MM-DD`) before the start date. `type` MUST be `expense`, `salary`, `other_income` or `refund`. `amount` MUST be greater than 0, with at most 2 decimals. `category` MUST be one of R22 for expenses and refunds, and empty for the rest.
- **FR-003**: The README MUST explain the file, with an example to copy.

**Importing**

- **FR-004**: I MUST be able to choose a file from "Settings".
- **FR-005**: Before saving, the app MUST tell me how many movements there are, their first and last date, and how many it replaces, and ask to confirm.
- **FR-006**: With one wrong row or more, nothing MUST be imported. The app MUST show the number and the reason of the first ten, and the total. The number is the one that the spreadsheet shows: the row with the names is 1.
- **FR-007**: Importing MUST replace all the previous history: everything is saved, or nothing changes.
- **FR-008**: The history MUST NOT change any balance, pocket, goal, pace or upcoming payment, nor open cycles, nor count as my last salary in the plan (R23).
- **FR-009**: The history MUST NOT appear in the lists of movements, nor be edited in the app: I correct the file and import it again.

**Statistics**

- **FR-010**: "Spending" MUST let me go back and forward between periods, and open at the current one. Each period goes from a salary, recorded or imported, to the day before the next one (R2).
- **FR-011**: What is before the oldest salary MUST be one period of its own.
- **FR-012**: Each past period MUST show its dates, its total and its categories, with the same rules as the current one (R14, R22).

### Key Entities

- **History**: the movements dated before the start date (D1). They are ordinary movements without a pocket or a cycle; the date is what tells them apart.

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: The example of R21 gives exactly what the rules say.
- **SC-002**: For any valid file, the first screen, the plan and the pockets show the same before and after importing it.
- **SC-003**: The sum of all the periods is all the spending: no expense is lost or counted twice.
- **SC-004**: 1,000 rows are imported in under 5 seconds on my phone.
- **SC-005**: With only the message of the app, I can find and correct every wrong row.

## Assumptions

- **The column is called `type`**, as in R21, not `kind` as in the issue.
- **The template is in the README**, as the issue asks. The app does not create the file.
- **The history cannot be deleted without importing another one.**
- "Spending" does not show income, only what I spent.

## Rule changes in this feature

In the same PR, with their examples:

- **R21**: both separators and the comma in amounts, the row number, that the history stays out of the lists and of R23, and the periods of "Spending".

## Out of Scope

- Exporting, and importing from a bank or from the database of v1.
- Comparing cycles, charts of several months, and the income of each cycle.
- Balances, savings or fixed costs in the history.
