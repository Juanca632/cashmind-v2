# Feature Specification: F9 · Budgets

**Feature Branch**: `feat/18-budgets`

**Created**: 2026-12-25

**Status**: Approved by the developer on 2026-12-26

**Input**: Issue #18: "Set money aside for a specific payment so it is not spent by mistake."

**Rules** (`docs/business-rules.md`): R6, R9, R10, R14, R16, R20, R22, R27, R28, D3

All examples use the base example of the rules: salary 2,000 €, savings 20 % (goal 400 €), fixed costs 900 € → balance 2,000 €, free balance 1,100 €, can spend 700 €.

## User Scenarios & Testing _(mandatory)_

### User Story 1 - I set money aside for a payment (Priority: P1)

In ten days I have to buy a birthday gift. I create a budget, "Birthday gift", with 60 €, and that money no longer counts as money that I can spend.

**Why this priority**: It is the reason for the feature: not spending by mistake the money of an important payment.

**Independent Test**: In the base example, create "Birthday gift" with 60 €: can spend goes from 700 € to 640 €, and the balance is still 2,000 €.

**Acceptance Scenarios**:

1. **Given** the base example, **When** I create "Birthday gift" with 60 €, **Then** can spend is 640 €, the free balance is 1,040 €, and neither the balance nor the 400 € still to save change (R16).
2. **Given** open budgets of 60 € and 100 €, **When** I open "Pockets", **Then** I see each one with its amount, and a total of 160 €, apart from my savings.
3. **Given** a free balance of 1,100 €, **When** I try to create a budget of 1,200 €, **Then** it is not saved and the app tells me that 1,100 € are free.
4. **Given** an open budget, **When** a new salary arrives, **Then** the budget is still there with its money (R16).

---

### User Story 2 - I pay it (Priority: P1)

I buy the gift. I open the budget, tap "Pay", correct the amount if it is not exactly what I had planned, and the budget is finished.

**Why this priority**: Without it the money would stay set aside for ever.

**Independent Test**: With the budget of 60 €, pay 55 €: can spend goes from 640 € to 645 €, and the budget leaves the list.

**Acceptance Scenarios**:

1. **Given** a budget of 60 €, **When** I tap "Pay", **Then** the amount is already 60 € and the date is today; I choose the category.
2. **Given** that budget, **When** I pay 60 €, **Then** can spend does not change (640 €), the balance is 1,940 €, and the budget closes.
3. **Given** that budget, **When** I pay 55 €, **Then** 5 € go back to the free balance, can spend is 645 €, and the budget closes (R16).
4. **Given** that budget, **When** I pay 70 €, **Then** the 10 € of difference come out of the free balance, can spend is 630 €, and the budget closes (R16).
5. **Given** a payment of 70 € in Leisure, **When** I open the list of movements, **Then** I see one expense of 70 € paid from "Birthday gift"; "Spending" counts the 70 € in Leisure (R22), and the pace only the 10 € (R20).

---

### User Story 3 - My plans change (Priority: P2)

The gift will cost more than I thought, or there will be no gift.

**Why this priority**: It happens often, but only after a budget exists.

**Independent Test**: Change the budget from 60 € to 80 €: can spend goes from 640 € to 620 €. Cancel it: can spend is 700 € again.

**Acceptance Scenarios**:

1. **Given** a budget of 60 €, **When** I change it to 80 €, **Then** can spend is 620 €; **When** I change it to 50 €, **Then** it is 650 €.
2. **Given** a budget, **When** I change its name, **Then** no amount changes.
3. **Given** a budget of 60 €, **When** I cancel it, **Then** the app tells me that 60 € go back to the free balance and asks me to confirm. If I accept, can spend is 700 € and the budget leaves the list.

---

### User Story 4 - I correct a payment (Priority: P2)

I typed the wrong amount, or recorded a payment that did not happen.

**Why this priority**: Every movement of the app can be corrected, but mistakes are the exception.

**Independent Test**: Correct the payment of 70 € to 55 €: can spend goes from 630 € to 645 €. Delete it: the budget is open again with 60 € and can spend is 640 €.

**Acceptance Scenarios**:

1. **Given** a budget of 60 € paid with 70 €, **When** I correct the payment to 55 €, **Then** can spend is 645 €, the same as if I had paid 55 € from the start.
2. **Given** a paid budget, **When** I delete its payment, **Then** the budget is open again with its 60 €, and can spend is 640 €. The app says so before I confirm.
3. **Given** a payment from a previous cycle, **When** I correct or delete it, **Then** the app shows the effect on the current balance and asks to confirm (R27).

### Edge Cases

- **The budget is higher than what I can spend, but not than what is free** (900 € in the base example): it is saved, and can spend is −200 €, in red. I may prefer it to saving, and the app reflects it.
- **The payment is higher than everything I have**: it is saved, because it already happened.
- **I raise a budget by more than the free balance holds**: it is not saved, and the app tells me how much is free.
- **I delete a payment lower than its budget, and I have already spent what went back**: the budget gets all its money again, and the free balance can go below 0.
- **I create a budget before my first salary**: it works with the money that is free.
- **The payment is dated before I created the budget** (I create it today and paid yesterday): it is saved. It cannot be a future date (R28) nor one before the start date (R18).
- **I delete the salary of the cycle**: the budgets keep their money (D2).
- **Two budgets with the same name**: allowed. They are short-lived, and each one is paid from its own screen.
- **A refund of something I paid from a budget**: it goes to the free balance, like any refund. The budget stays closed.
- **I pay in two parts** (a deposit and the rest): one payment closes the budget, so I create two budgets.

## Requirements _(mandatory)_

### Functional Requirements

**Budgets**

- **FR-001**: I MUST be able to create a budget with a name and an amount greater than 0. Both are required.
- **FR-002**: Creating a budget MUST move its amount out of the free balance, without changing the balance or what is still to save (R9, R16).
- **FR-003**: A budget MUST stay open until I pay it or cancel it, also across cycles.
- **FR-004**: I MUST be able to change the name and the amount of an open budget; the difference comes out of, or goes back to, the free balance.
- **FR-005**: Creating or raising a budget MUST NOT take more than the free balance holds, and the app MUST say how much is free.
- **FR-006**: Cancelling MUST ask to confirm, and then send all its money to the free balance, dated today.

**Paying**

- **FR-007**: I MUST be able to pay an open budget from its own screen, with amount, date, category and an optional note. The amount starts as that of the budget.
- **FR-008**: A payment MUST close the budget. What is left goes back to the free balance, and anything above comes out of it (R16). Everything is saved, or nothing is.
- **FR-009**: The lists of movements MUST show a payment as one expense with its full amount and the name of its budget.
- **FR-010**: Statistics by category MUST count the full payment (R22). The pace MUST count only the part that came out of the free balance (R20).

**Correcting**

- **FR-011**: I MUST be able to edit the amount, date, category and note of a payment. The result MUST be the same as if I had recorded it like that from the start.
- **FR-012**: Deleting a payment MUST open its budget again with all its money, and ask to confirm first.
- **FR-013**: Correcting or deleting a payment of a previous cycle MUST show the effect on the current balance and ask to confirm (R27).

**Where**

- **FR-014**: The "Savings" screen MUST become "Pockets", with my savings and my budgets apart, each with its total. The link on the first screen changes its name too.
- **FR-015**: The movements MUST show the money that I set aside for a budget and the money that goes back when I cancel it. They are changed only from the budget.

### Key Entities

- **Budget**: a pocket (R10) with a name, an amount and whether it is open, paid or cancelled.
- **Budget payment**: the only expense that closes a budget. It has its full amount, a date, a category and a note.

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: After any sequence of budgets, payments, corrections, cancellations and salaries, total balance = free balance + everything in pockets, to the cent (R9), and no budget is negative.
- **SC-002**: Every example of R16 gives exactly the numbers in the rules.
- **SC-003**: I can create a budget in under 15 seconds from the first screen.
- **SC-004**: Closing a budget, by paying or by cancelling, never leaves money in it.

## Assumptions

- **A budget has no date.** R16 only asks for a name and an amount. Whether it needs one is decided in F10 (#19), which shows the upcoming payments.
- **Changing the amount of a budget changes the money I set aside for it**, with its original date, also when it was in a previous cycle. No balance of the past depends on it, so R27 does not ask: only the free balance of today changes.
- **"Add movement" does not offer budgets in "Paid from".** That list is for savings pockets. A payment from a budget closes it, so it has its own button.
- **There is no list of paid or cancelled budgets.** Their movements stay in "All movements". A cancelled budget is not restored: I create it again.
- **The first screen does not show the budgets**: it keeps the three numbers of R15.
- Simple screens, like those of F4.

## Rule changes in this feature

These gaps are not covered by `docs/business-rules.md` and are added to R16, with their examples, in the same PR:

- A budget cannot take more than the free balance holds, when it is created or raised.
- The amount of an open budget can change: 60 € → 80 € → can spend 640 → 620 €.
- One payment closes the budget. Correcting it gives the same result as recording it right from the start; deleting it opens the budget again with all its money.

## Out of Scope

- Upcoming payments on the first screen, and dates or reminders for budgets (F10, #19).
- Budgets that repeat every month (fixed costs are for that) and spending limits per category.
- Paying a budget in several parts.
