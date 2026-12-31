# Feature Specification: F10 · Upcoming payments

**Feature Branch**: `feat/19-upcoming-payments`

**Created**: 2026-12-30

**Status**: Approved by the developer on 2026-12-30

**Input**: Issue #19: "Show on home the fixed costs (and budgets) coming up in the next days, like Revolut."

**Rules** (`docs/business-rules.md`): R5, R10, R16, R17, R28, and the new R29

All examples use the base example of the rules: rent 700 € on day 5 and phone 200 € on day 12. Today is 30 Dec.

## User Scenarios & Testing _(mandatory)_

### User Story 1 - I see the fixed costs that come soon (Priority: P1)

I open the app and see, without tapping, which payments are coming in the next two weeks, when, and how much each one is.

**Why this priority**: It is the reason for the feature, and it needs nothing that I have not already recorded.

**Independent Test**: In the base example, on 30 Dec, the first screen lists rent, 5 Jan, 700 €, and then phone, 12 Jan, 200 €.

**Acceptance Scenarios**:

1. **Given** the base example, **When** I open the app on 30 Dec, **Then** I see rent (5 Jan, 700 €) and phone (12 Jan, 200 €), in that order.
2. **Given** the same, **When** I open it on 28 Dec, **Then** I see only the rent: the phone is 15 days away.
3. **Given** the same, **When** I open it on 5 Jan, **Then** the rent has been paid and is a movement, no longer an upcoming payment (R17).
4. **Given** the list, **When** I tap a fixed cost, **Then** it opens, and I can change it.

---

### User Story 2 - I give a budget a date (Priority: P1)

The birthday is on 3 January. I put that date on the budget, and it appears among my upcoming payments.

**Why this priority**: Budgets are the payments that nobody makes for me, so they are the easiest to forget.

**Independent Test**: Create "Birthday gift" with 60 € and the date 3 Jan: it is the first upcoming payment. Remove its date: it leaves the list and keeps its 60 €.

**Acceptance Scenarios**:

1. **Given** the base example, **When** I create "Birthday gift" with 60 € for 3 Jan, **Then** the list is gift (3 Jan, 60 €), rent, phone.
2. **Given** a new budget, **When** I save it without a date, **Then** it is saved, as today, and does not appear among the upcoming payments.
3. **Given** an open budget, **When** I add, change or remove its date, **Then** the list follows, and no amount changes.
4. **Given** a budget in the list, **When** I tap it, **Then** its screen opens, with its date and the "Pay" button.
5. **Given** a budget in the list, **When** I pay it or cancel it, **Then** it leaves the list.

---

### User Story 3 - I see what I forgot to pay (Priority: P2)

The date of the gift has passed and I have not recorded the payment. The app keeps it in sight.

**Why this priority**: Without it, a budget would disappear on the day it matters most.

**Independent Test**: With the gift for 3 Jan still open, open the app on 4 Jan: it is first in the list, marked as overdue.

**Acceptance Scenarios**:

1. **Given** a budget for 3 Jan, **When** I open the app on 3 Jan, **Then** it says that it is for today.
2. **Given** the same, still open, **When** I open it on 4 Jan or any later day, **Then** it is first in the list, marked as overdue with words and not only with color.

### Edge Cases

- **Nothing in the next 14 days**: the section does not appear.
- **More than three payments**: the three closest ones are shown, with a button that shows all of them, so that the movements stay close.
- **Two payments on the same day**: fixed costs first, and then in the order in which I created them.
- **A cancelled fixed cost, a savings pocket, or a paid or cancelled budget**: never in the list.
- **A fixed cost whose next date I moved back to one already paid**: that payment is not announced, because it will not be recorded again (R17).
- **I delete the payment of a budget**: the budget opens again with its date (R16), also if it is overdue.
- **I edit an overdue budget**: I can keep its date or remove it; a new date cannot be in the past.
- **Before my first salary**: the list works the same.
- **The day changes while the app is open**: the list is up to date the next time the screen is shown.
- **Long names and amounts, with large text**: both can be read in full.

## Requirements _(mandatory)_

### Functional Requirements

**The list**

- **FR-001**: The first screen MUST list the payments of the next 14 days: from tomorrow for fixed costs, and from today for budgets, both up to day 14 included (R29).
- **FR-002**: Each payment MUST show its name, its date and its amount: for a fixed cost, that of the plan; for a budget, what it holds.
- **FR-003**: The list MUST go from the earliest date to the latest.
- **FR-004**: With more than three payments, only the first three MUST be shown until I ask for all of them.
- **FR-005**: Without payments, the section MUST NOT appear.
- **FR-006**: Tapping a payment MUST open its fixed cost or its budget.
- **FR-007**: An open budget whose date has passed MUST stay in the list, first and marked as overdue, until I pay it, cancel it or change its date.
- **FR-008**: The list MUST only inform: it MUST NOT change any balance, nor what I can spend.

**The date of a budget**

- **FR-009**: A budget MUST be able to have a date, which is optional. I MUST be able to add, change and remove it while the budget is open.
- **FR-010**: A new date MUST be today or later. The one that a budget already has can be kept.
- **FR-011**: "Pockets" and the screen of the budget MUST show its date, if it has one.
- **FR-012**: The budgets that I already have MUST stay as they are, without a date.

### Key Entities

- **Budget** (F9): gets an optional date, the day I expect to pay it.

There are no new entities: the list comes from the fixed costs and the budgets.

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: I know which payment comes next, when and how much, without tapping.
- **SC-002**: Every example of R29 gives exactly the list in the rules.
- **SC-003**: For any plan, every fixed payment that the app records was in the list the day before, with the same date and amount, unless I changed the plan in between.
- **SC-004**: Balance, can spend and still to save are the same with and without dates on the budgets.

## Assumptions

- **14 days.** It is enough to prepare for a payment, and both frequencies of R17 are longer, so a fixed cost appears at most once. It is not a setting.
- **A budget is never paid by itself** on its date: I pay it from its screen (R16). There are no notifications.
- **The payment of a budget still starts with today's date**, not with the date of the budget.
- **The list does not say whether the money is set aside**, nor adds a total: what I can spend already counts it.
- The list goes above the movements and below the numbers and the links.

## Rule changes in this feature

In the same PR, with their examples:

- **R16**: a budget can have a date, today or later, which I can change or remove. It moves no money.
- **R29 (new)**: what the upcoming payments are, the 14 days, their order, and the overdue budgets.

## Out of Scope

- Notifications and reminders.
- Paying from the list, and a calendar or a screen of its own.
- Payments further away than 14 days.
