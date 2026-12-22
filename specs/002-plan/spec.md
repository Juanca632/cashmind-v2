# Feature Specification: F2 · Plan

**Feature Branch**: `feat/10-plan`

**Created**: 2026-12-22

**Status**: Draft

**Input**: Issue #10: "Screen to manage fixed costs (amount, frequency, next payment, category) and the savings %."

**Rules** (`docs/business-rules.md`): R17, R18, R19, R22, R23, R24

## User Scenarios & Testing _(mandatory)_

### User Story 1 - Set up my fixed costs (Priority: P1)

I open my plan and add what I pay regularly: rent, phone, gym. I see the list, the total and how much it weighs against my last salary.

**Why this priority**: The maximum savings % depends on the fixed costs, and F3 needs them to set money aside.

**Independent Test**: With a salary of 2,000 € recorded, add rent and phone, then close and reopen the app: both are listed, with a total of 900 € and "45 % of your salary".

**Acceptance Scenarios**:

1. **Given** no fixed costs, **When** I open the plan, **Then** I see a total of 0 € and a message inviting me to add the first one.
2. **Given** a last salary of 2,000 €, **When** I add rent (700 €, monthly, next payment on the 5th, Housing) and phone (200 €, monthly, next payment on the 12th, Subscriptions), **Then** the list shows both, the total is 900 €, and the plan says "45 % of your salary" and a maximum savings of 55 % (R23).
3. **Given** a gym of 30 € every 4 weeks, **When** I add it, **Then** it adds 30 € to the total: one payment, whatever the frequency (R17).
4. **Given** a fixed cost with no name, amount, next payment date or category, **When** I try to save it, **Then** it is not saved and the app says what is missing.

---

### User Story 2 - Choose my savings % (Priority: P1)

I choose what part of my salary I want to save. The app shows the maximum that fits and does not let me go over it.

**Why this priority**: It is the "save first" of the app: without a savings %, every goal is 0 €.

**Independent Test**: With a salary of 2,000 € and fixed costs of 900 €, try to save 60 % and then 20 %: only 20 % is saved, and the current cycle keeps its goal.

**Acceptance Scenarios**:

1. **Given** a last salary of 2,000 € and fixed costs of 900 €, **When** I enter 60 %, **Then** it is not saved and the app explains that the maximum is 55 % (R23).
2. **Given** the same plan, **When** I enter 55 %, **Then** it is saved.
3. **Given** a current cycle with 20 % and a goal of 400 €, **When** I change the savings to 25 %, **Then** the app says that it applies from the next cycle and the current goal stays at 400 €; the next salary of 2,000 € opens a cycle with a goal of 500 € (R19).
4. **Given** fixed costs that exceed my last salary, **When** I save 0 %, **Then** it is saved, and the app warns that nothing can be saved. Any other % is rejected (R23).

---

### User Story 3 - Correct or cancel a fixed cost (Priority: P2)

My rent goes up or I leave the gym, so I change or cancel that fixed cost.

**Why this priority**: The plan changes over time, but only after it has been set up.

**Independent Test**: Change the amount of one fixed cost and cancel another: the total, the weight and the maximum savings % are updated.

**Acceptance Scenarios**:

1. **Given** a rent of 700 €, **When** I change it to 750 €, **Then** the total, the weight and the maximum are updated.
2. **Given** a fixed cost, **When** I cancel it, **Then** the app asks me to confirm; if I accept, it leaves the list and no longer counts.
3. **Given** any confirmation, **When** I dismiss it, **Then** nothing changes.
4. **Given** a last salary of 2,000 €, fixed costs of 900 € and savings of 55 %, **When** I add a fixed cost of 100 €, **Then** it is saved and the app warns that my savings % no longer fits and that the new maximum is 50 % (R23).

### Edge Cases

- **No salary recorded yet**: I can still set up the whole plan. The app shows the total in euros and says that the weight and the maximum will appear once I record a salary. Any savings % from 0 to 100 is accepted.
- **The saved % no longer fits** (a fixed cost was added or raised, the last salary is lower, or the first salary arrives after the plan): the app never changes my % on its own. The plan shows the warning and the new maximum until I fix it. Meanwhile the goal is capped (R24).
- **Last salary**: the one with the most recent date, not the last one I typed. If it is edited or deleted, the plan uses the new figures.
- **Next payment date in the past**: accepted, because the first setup needs it (R18).
- **Amount**: same rules as a movement: greater than 0, at most two decimals, comma or dot.
- **Savings %**: whole numbers from 0 to 100. Empty or with decimals is not accepted.
- **Saving the same %**: nothing changes.
- **Leaving a form without saving**: nothing changes.

## Requirements _(mandatory)_

### Functional Requirements

- **FR-001**: I MUST be able to add a fixed cost with a name, an amount, a frequency (monthly or every 4 weeks), the date of its next payment and one category from the fixed list (R17, R22). All are required.
- **FR-002**: I MUST be able to edit every field of a fixed cost.
- **FR-003**: I MUST be able to cancel a fixed cost, always after confirming. A cancelled one is not listed and does not count.
- **FR-004**: The plan MUST list the active fixed costs, soonest payment first, each with its name, amount, frequency, next payment date and category, and MUST show the total of one payment of each (R17).
- **FR-005**: The plan MUST show the weight of the fixed costs against the last recorded salary and the maximum savings %, updated after every change (R23).
- **FR-006**: Without a recorded salary, the plan MUST say why the weight and the maximum are missing, and MUST NOT block saving.
- **FR-007**: I MUST be able to set the savings % as a whole number from 0 to 100.
- **FR-008**: The app MUST NOT save a savings % that, added to the fixed costs, exceeds 100 % of the last salary, and MUST explain the maximum. 0 % is always accepted (R23).
- **FR-009**: Adding or editing a fixed cost MUST NOT be blocked by the 100 % limit. If the current savings % no longer fits, the plan MUST warn and show the new maximum (R23).
- **FR-010**: When the fixed costs alone exceed the last salary, the plan MUST warn that nothing can be saved (R23, R24).
- **FR-011**: A new savings % MUST apply from the next salary recorded, and MUST NOT change any existing cycle. The app MUST say so when there is a current cycle (R19).
- **FR-012**: When something cannot be saved, the app MUST say which field is wrong and keep what I typed.
- **FR-013**: I MUST be able to reach the plan from the first screen of the app.
- **FR-014**: The plan MUST be kept on the device and still be there after closing the app.

### Key Entities

- **Fixed cost**: something I pay regularly: name, amount, frequency, next payment date, category, and whether it is active or cancelled.
- **Savings %**: the part of the salary I want to save. Each change is kept, so that past cycles keep theirs.

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: I can add a fixed cost in under 30 seconds from opening the plan.
- **SC-002**: With a recorded salary, no savings % above the maximum shown can be saved.
- **SC-003**: After any sequence of changes to the plan, the goal of every existing cycle is unchanged, to the cent.
- **SC-004**: After any change to the fixed costs, the total equals the sum of the listed ones, to the cent.

## Assumptions

- **The plan can be set up before the first salary**, because the first-run flow sets up the plan and then records the salary.
- **A cycle uses the savings % in force when its salary is recorded** in the app, even if the salary has an earlier date. This is how F1 already works.
- **A cancelled fixed cost cannot be restored**; I add it again.
- The app is in English and amounts are in euros.

## Out of Scope

- Setting aside fixed costs, paying them on their date, moving their next date, and adjusting this cycle's reserve when one changes or is cancelled (F3, #11). Until F3, fixed costs only affect the plan screen, not balances or goals.
- Variable fixed costs, such as electricity (F3, #11).
- Upcoming payments on the home screen (F10, #19).
- The first-run flow (F6, #14).
- Other frequencies, such as yearly or weekly.
