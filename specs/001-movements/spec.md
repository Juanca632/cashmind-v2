# Feature Specification: F1 · Movements

**Feature Branch**: `feat/9-movements`

**Created**: 2026-12-19

**Status**: Draft

**Input**: Issue #9: "Add, edit and delete movements: salary, other income, refund and expense (with category, date and note)."

**Rules** (`docs/business-rules.md`): R1, R2, R3, R12, R13, R14, R22, R24, R27, R28, D2, D3

## User Scenarios & Testing _(mandatory)_

### User Story 1 - Record an expense and see the balance (Priority: P1)

I open the app, record what I just spent and see it in my list of movements, with my balance updated.

**Why this priority**: It is what I do every day, and the smallest useful version of the app.

**Independent Test**: Record an expense, then close and reopen the app: the expense is still listed and the balance is lower by its amount.

**Acceptance Scenarios**:

1. **Given** no movements, **When** I open the app, **Then** I see a balance of 0 € and a message inviting me to record the first movement.
2. **Given** a balance of 2,000 €, **When** I record an expense of 30 € in Eating out, **Then** it appears in the list and the balance is 1,970 € (R1).
3. **Given** the new movement form, **When** I open it, **Then** the type is "Expense" and the date is today.
4. **Given** an expense without a category, **When** I try to save it, **Then** it is not saved and the app asks for a category (R22).
5. **Given** today is 12 Dec, **When** I choose a date, **Then** I cannot choose 14 Dec (R28).
6. **Given** a balance of 20 €, **When** I record an expense of 30 €, **Then** it is saved and the balance is −10 € (the app does not block reality).

---

### User Story 2 - Record income (Priority: P1)

I record my salary, another income or a refund. My salary starts a new cycle.

**Why this priority**: Without income the balance means nothing, and every later feature depends on the cycle.

**Independent Test**: Record a salary and then another income: the balance rises by both, and only the salary starts a cycle.

**Acceptance Scenarios**:

1. **Given** a balance of 0 €, **When** I record a salary of 2,000 € dated 25 Nov, **Then** the balance is 2,000 € and the current cycle starts on 25 Nov (R2, R12).
2. **Given** a cycle started on 25 Nov, **When** I record other income of 50 € dated 3 Dec, **Then** the balance rises by 50 € and the cycle does not change (R12).
3. **Given** a refund, **When** I record it, **Then** I must choose a category, and the balance rises by its amount (R14).
4. **Given** a salary or other income, **When** I fill in the form, **Then** no category is asked for (R22).

---

### User Story 3 - Correct or delete a movement (Priority: P2)

I made a mistake, so I open the movement and correct or delete it. If it belongs to a previous cycle, the app tells me how my current balance changes before saving.

**Why this priority**: Mistakes are common, but they can only be fixed once recording works.

**Independent Test**: With two cycles recorded, edit an expense in each one: only the one in the previous cycle shows the effect and asks to confirm.

**Acceptance Scenarios**:

1. **Given** an expense of the current cycle, **When** I change its amount and save, **Then** the list and the balance are updated without a confirmation.
2. **Given** an expense of 50 € in a previous cycle, **When** I change it to 15 €, **Then** the app says "This change modifies your current balance by +35 €. Continue?" and saves only if I accept (R27).
3. **Given** an expense of 50 € in a previous cycle, **When** I delete it, **Then** the confirmation shows +50 € (R27).
4. **Given** any confirmation, **When** I cancel it, **Then** nothing changes.
5. **Given** a movement of the current cycle, **When** I delete it, **Then** the app asks me to confirm, because it cannot be undone.
6. **Given** a salary, **When** I change its amount or date, **Then** its cycle recalculates its goal with its stored savings %, or moves its start date (D2).
7. **Given** a salary, **When** I delete it, **Then** the confirmation warns that its cycle is deleted too. My other movements are kept (D2).

### Edge Cases

- **No salary yet**: there is no cycle. Movements can be recorded and edited, and none counts as belonging to a previous cycle.
- **Date moved across cycles**: the app asks to confirm if either the old or the new date is in a previous cycle.
- **Edit with no effect on the balance** (e.g. the note) in a previous cycle: the confirmation says that the balance does not change.
- **Salary recorded late** with an earlier date: its cycle starts on the salary's date, not on the day I record it.
- **Deleting the current salary**: the previous cycle becomes the current one again.
- **Amount**: 0, empty, negative or with more than two decimals is not accepted. Both `12,50` and `12.50` mean 12.50 €.
- **Leaving the form without saving**: nothing is recorded.

## Requirements _(mandatory)_

### Functional Requirements

- **FR-001**: I MUST be able to record a movement of type expense, salary, other income or refund, with an amount, a date and an optional note (R12).
- **FR-002**: An expense and a refund MUST have one category from the fixed list; a salary and other income MUST NOT have one (R22).
- **FR-003**: The app MUST NOT accept a date after today (R28).
- **FR-004**: The amount MUST be greater than 0, in euros with at most two decimals.
- **FR-005**: When a movement cannot be saved, the app MUST say which field is wrong and keep what I typed.
- **FR-006**: The app MUST list the movements, most recent date first, each with its type, amount, date, and its category and note when it has them. Money in and money out MUST be distinguishable without relying on color alone.
- **FR-007**: The app MUST show the total balance, updated after every change (R1).
- **FR-008**: Recording a salary MUST start a cycle on the salary's date, with the goal given by the current savings % (R2, R3, R12, R24). Without a plan, the savings % is 0 and the goal is 0 €.
- **FR-009**: I MUST be able to edit the amount, date, category and note of a movement. Its type cannot be changed.
- **FR-010**: I MUST be able to delete a movement, always after confirming.
- **FR-011**: Before saving an edit or a deletion in a previous cycle, the app MUST show the effect on the current balance and ask to confirm (R27). A movement is in a previous cycle when it is dated before the start of the current one.
- **FR-012**: Editing a salary MUST update its cycle, and deleting it MUST delete its cycle (D2). Changing any other movement MUST NOT change the goal of any cycle (R13, R27).
- **FR-013**: A salary and its cycle MUST be saved, changed or deleted together: never one without the other.
- **FR-014**: Movements MUST be kept on the device and still be there after closing the app.

### Key Entities

- **Movement**: money that enters or leaves the account: type, amount, date, category (expense and refund only) and note.
- **Cycle**: the period that a salary opens, up to the day before the next salary. It keeps the savings % and the goal it started with.

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: I can record an expense in under 15 seconds from opening the app.
- **SC-002**: After any sequence of recording, editing and deleting, the balance equals the sum of the listed movements, to the cent.
- **SC-003**: 100 % of the edits and deletions in previous cycles show their effect before being applied.
- **SC-004**: With 1,000 movements, the list opens in under 1 second and scrolls smoothly on my phone.

## Assumptions

- **One salary a month, in one payment.** Only a salary starts a cycle. A second salary would be recorded as other income; supporting several salaries is not needed now.
- **Type is not editable**, because changing to or from a salary would create or delete a cycle. To fix a wrong type, I delete the movement and record it again.
- **Every movement counts towards the balance** until the start date exists (F6).
- **All money goes into or out of the free balance**, because there are no other places to choose yet (F4, F9).
- **Adding** a movement dated in a previous cycle does not ask to confirm: R27 only covers editing and deleting.
- The app is in English and amounts are in euros.

## Out of Scope

- Setting up fixed costs and the savings % (F2, #10).
- Setting aside and paying fixed costs automatically (F3, #11).
- Savings pockets and paying from a pocket (F4, #12).
- "Can spend" and "still to save" (F5, #13).
- Start date and opening balances (F6, #14).
- Pace and statistics by category (F7, #15; F8, #16).
- Searching and filtering movements.
