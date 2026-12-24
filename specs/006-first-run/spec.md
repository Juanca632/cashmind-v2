# Feature Specification: F6 · First run

**Feature Branch**: `feat/14-first-run`

**Created**: 2026-12-24

**Status**: Approved

**Input**: Issue #14: "First-run flow: choose a start date, enter opening balances (account and pockets), set up the plan, then record movements since the start date."

**Rules** (`docs/business-rules.md`): R1, R10, R11, R17, R18, R27, R28, D1, D2, D3

Example used below: today is 15 Dec and my last salary, 2,000 €, arrived on 5 Dec. I start on **4 Dec**, with 500 € in my account and 600 € in Livret A. My plan is 20 % and rent, 900 €, next payment on 6 Dec.

## User Scenarios & Testing _(mandatory)_

### User Story 1 - I start with my real money (Priority: P1)

The first time I open the app, it asks from which day I want to start and how much I had that day, in my account and in each savings pocket.

**Why this priority**: Without it the balance starts at 0 € and never matches my bank.

**Independent Test**: Start on 4 Dec with 500 € and Livret A with 600 €: the balance is 1,100 €, I can spend 500 € and Livret A holds 600 €.

**Acceptance Scenarios**:

1. **Given** the app was never set up, **When** I open it, **Then** I see the setup and not the home screen.
2. **Given** the setup, **When** I choose 4 Dec, 500 € in the account and add Livret A with 600 €, **Then** the app shows the total, 1,100 €, before I save.
3. **Given** I saved it, **When** I reach the home screen, **Then** the balance is 1,100 € and I can spend 500 €, with nothing about saving yet.
4. **Given** I saved it, **When** I open the app again, **Then** the setup does not come back.
5. **Given** the setup half filled in, **When** I close the app, **Then** nothing was saved and the setup starts again.

---

### User Story 2 - My current cycle is complete (Priority: P1)

After the balances, the app takes me to my plan, and then asks me to record what happened since the start date. It pays my fixed costs of those days by itself.

**Why this priority**: It lets me use the app in the middle of a cycle instead of waiting for the next salary.

**Independent Test**: In the example, set up the plan, record the salary of 5 Dec and an expense of 100 € on 10 Dec: balance 2,100 €, can spend 1,100 €, 400 € still to save, and a single rent payment.

**Acceptance Scenarios**:

1. **Given** I saved the balances, **When** I continue, **Then** I reach my plan, with a notice: use the real next payment date counting from 4 Dec, and do not record those payments by hand.
2. **Given** the plan of the example, **When** I add rent with its next payment on 6 Dec, **Then** the app asks me to confirm 1 payment of 900 € and records it on 6 Dec (R17, R18).
3. **Given** the same, **When** I record the salary dated 5 Dec, **Then** the goal is 400 €, the rent comes out of what the salary set aside, the balance is 2,200 € and I can spend 1,200 € (D2).
4. **Given** no salary since the start date, **When** I see the home screen, **Then** it reminds me to record everything since 4 Dec, salary included, except fixed costs. The reminder goes away with the first salary.

---

### User Story 3 - I correct an opening balance (Priority: P2)

Days later I see that I had 520 € and not 500 €, or that I forgot a pocket.

**Why this priority**: A wrong opening balance makes every number wrong, but it can wait until the numbers exist.

**Independent Test**: Change the account from 500 € to 520 €: the balance and what I can spend go up by 20 €, and what is still to save does not change.

**Acceptance Scenarios**:

1. **Given** the app is set up, **When** I open "Opening balances" from "All movements", **Then** I see the start date and each opening balance, and I can change the amounts.
2. **Given** a change from 500 € to 520 €, **When** I save, **Then** the app tells me that my balance changes by +20 € and asks me to confirm (R27).
3. **Given** I forgot Travel, with 300 €, **When** I add it there, **Then** Travel holds 300 €, the balance goes up by 300 €, and it does not count as saved this cycle (R11, R18).
4. **Given** Livret A had 600 € and I already took out 450 €, **When** I try to lower its opening balance to 400 €, **Then** it is not saved and the app tells me why (D3).

---

### User Story 4 - I leave my test data behind (Priority: P2)

I have been trying the app with invented data. When I set it up for real, I can start from zero.

**Why this priority**: It is needed once. Clearing Expo Go from the phone's settings could also delete the data of CashMind v1.

**Independent Test**: With test movements, pockets and a plan, choose "Start from zero" and confirm: nothing of them is left and the setup continues empty.

**Acceptance Scenarios**:

1. **Given** the app has data but was never set up, **When** I open it, **Then** the setup asks me first: start from zero or keep my data.
2. **Given** "Start from zero", **When** I confirm, **Then** all my movements, pockets, fixed costs, cycles and plan are deleted. If I do not confirm, nothing is.
3. **Given** "Keep my data", **When** I choose the start date, **Then** it cannot be later than my first movement, and my pockets are already in the list.

### Edge Cases

- **The start date is today**: it works. There is no goal until the next salary.
- **Money that moved on the start date itself**: opening balances are what I had **before** the movements of that day, so I record those too.
- **0 € in the account, or a pocket with 0 €**: accepted.
- **I record or change a movement to a date before the start date**: it is not saved, and the app says from which date I can record. The calendar does not offer those days.
- **A fixed cost with its next payment before the start date**: it is not saved either. That payment is already in the opening balances.
- **The rent is recorded before the salary**: until I record the salary, I can spend −400 € (500 − 900), in red. The reminder explains what is missing.
- **I skip the plan**: I can. Without a plan, a salary has a goal of 0 €, so the app says that the plan goes before the salary.
- **The same pocket name twice**: it is not accepted (R10).
- **A closed pocket**: its opening balance cannot change until I reopen it (R10).

## Requirements _(mandatory)_

### Functional Requirements

**Setup**

- **FR-001**: While there is no start date, the app MUST show the setup instead of any other screen.
- **FR-002**: The setup MUST ask for a start date, up to today, and suggest the day before my last salary.
- **FR-003**: It MUST ask how much was in the account **outside** the savings pockets, 0 € or more, and let me add any number of savings pockets with a name and an amount.
- **FR-004**: It MUST show the total of what I entered before saving, so that I can compare it with my banks.
- **FR-005**: The start date, the pockets and their opening balances MUST be saved together, or not at all.
- **FR-006**: Then it MUST take me to the plan, which I can leave for later, and from there to the home screen.

**Opening balances**

- **FR-007**: An opening balance MUST count in the balances from the start date, and MUST NOT count as income, as saving or in statistics (R11, R18).
- **FR-008**: I MUST be able to change the amounts later, and add a pocket that I forgot, seeing the effect on my balance before confirming.
- **FR-009**: No change to an opening balance MUST leave a savings pocket below 0 (D3).
- **FR-010**: Opening balances MUST appear in the list of movements, and cannot be deleted from it.

**Since the start date**

- **FR-011**: No movement, payment or next payment of a fixed cost MUST be dated before the start date; the app MUST say which date is the first one.
- **FR-012**: The plan, during the setup, and the home screen, until the first salary, MUST say that fixed cost payments are not recorded by hand.

**Existing data**

- **FR-013**: If there is data and no start date, the setup MUST let me delete everything, after confirming, or keep it.
- **FR-014**: Deleting everything MUST NOT be possible from any other place, and MUST NOT touch the data of another app.

### Key Entities

- **Start date**: a single date. Nothing that I record is dated before it.
- **Opening balance**: what a place held at the start date: one for the account and one for each pocket that had money.

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: I can enter the start date, my account and two pockets in under 2 minutes.
- **SC-002**: After recording everything since the start date, the balance of the app is the same as my real money, to the cent.
- **SC-003**: The result does not depend on the order in which I record the salary, the expenses and the plan's payments (D2), as long as the savings % is set before the salary.
- **SC-004**: After any sequence of corrections, total balance = free balance + everything in pockets (R9), and no savings pocket is negative.

## Assumptions

- **The start date does not change after the setup**; the amounts do.
- **An overdrawn account (below 0 €) at the start date is not supported.**
- **The app does not ask what is set aside for fixed costs** at the start date: the first salary sets it aside.
- Simple screens, like those of F1–F5.

## Rule changes in this feature

These details are added to `docs/business-rules.md`, with their examples, in the same PR:

- **R18**: the opening balance of the account is what is outside the savings pockets; opening balances are what I had before the movements of the start date; I can correct their amounts, but not the date.
- **R18, D1**: only imported history can be dated before the start date. A movement or a next payment before it is not saved.

## Out of Scope

- Importing history (F11, #20). It will use the start date.
- Deleting all my data once the app is set up, and backups.
- Turning on the app lock (F12, #17).
- Changing the start date.
