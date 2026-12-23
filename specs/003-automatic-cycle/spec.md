# Feature Specification: F3 · Automatic cycle

**Feature Branch**: `feat/11-automatic-cycle`

**Created**: 2026-12-23

**Status**: Draft

**Input**: Issue #11: "When a salary is recorded, reserve one payment of each fixed cost and compute the goal. When the app opens, pay every fixed cost due (dated on its real date) and move its next date."

**Rules** (`docs/business-rules.md`): R2, R3, R4, R5, R13, R17, R18, R24, R27, D2, D3, and the edge cases on a fixed cost that changes or is cancelled

## User Scenarios & Testing _(mandatory)_

### User Story 1 - My salary sets my fixed costs aside (Priority: P1)

I record my salary and the app sets aside the money for my fixed costs at once, so I never take it for money to spend.

**Why this priority**: It is the heart of the app, and the payments need this money.

**Independent Test**: With rent (700 €) and phone (200 €) in the plan and 20 % of savings, record a salary of 2,000 €: the balance is 2,000 €, 900 € are set aside and the goal is 400 €.

**Acceptance Scenarios**:

1. **Given** fixed costs of 900 € and 20 % of savings, **When** I record a salary of 2,000 €, **Then** the balance is 2,000 €, 900 € are set aside for fixed costs and the goal is 400 € (R3, R4).
2. **Given** fixed costs of 900 € and 20 % of savings, **When** I record a salary of 1,100 €, **Then** the goal is 200 € (R24).
3. **Given** a salary of 800 € and fixed costs of 900 €, **When** I record it, **Then** 900 € are set aside, the goal is 0 €, and the app warns that my salary does not cover my fixed costs (R24).
4. **Given** no fixed costs, **When** I record a salary, **Then** nothing is set aside.

---

### User Story 2 - My fixed costs pay themselves (Priority: P1)

On the day a fixed cost is due, the app records its payment. I do not have to remember it, and it is never recorded twice.

**Why this priority**: Without it, the money set aside would never go out and the balance would be wrong.

**Independent Test**: With 900 € set aside and rent due on the 5th, open the app on the 7th: one payment of 700 € dated on the 5th, 200 € still set aside, next payment on the 5th of the next month. Close and open again: nothing else changes.

**Acceptance Scenarios**:

1. **Given** 900 € set aside and rent (700 €) due on 5 Jan, **When** I open the app on 7 Jan, **Then** there is one rent payment dated 5 Jan, 200 € are still set aside, and the next payment is on 5 Feb (R5, R17).
2. **Given** that payment, **When** I open the app again, any number of times, **Then** no other payment is recorded.
3. **Given** a gym of 30 € every 4 weeks that falls twice in the cycle, **When** the second payment is due and nothing is set aside for it, **Then** its 30 € come out of the free balance (R17).
4. **Given** 50 € set aside in total and a payment of 80 €, **When** it is paid, **Then** 50 € come from what was set aside and 30 € from the free balance, and I see a single payment of 80 € (D3).
5. **Given** I have not opened the app for three months, **When** I open it, **Then** every payment due is recorded, each on its own date.
6. **Given** a monthly cost paid on the 31st, **When** February comes, **Then** it is paid on 28 Feb, and the next one on 31 Mar.

---

### User Story 3 - The real bill was different (Priority: P2)

My electricity bill is not the same every month. The app records the amount in my plan, and I correct it when the bill arrives.

**Why this priority**: It is common with electricity and gas, but it only matters once payments work.

**Independent Test**: With an automatic payment of 60 €, change it to 72 € and then to 50 €: the free balance changes by −12 € and then +10 € with respect to the original, and nothing stays set aside for it.

**Acceptance Scenarios**:

1. **Given** electricity of 60 € paid with 60 € set aside, **When** I change that payment to 72 €, **Then** the extra 12 € come out of the free balance.
2. **Given** the same payment, **When** I change it to 50 €, **Then** the 10 € left go back to the free balance.
3. **Given** either change, **When** I look at my plan, **Then** electricity is still 60 €: only that payment changed.
4. **Given** an automatic payment, **When** I delete it, **Then** all its money goes to the free balance and the app does not record it again.

---

### User Story 4 - I correct my salary (Priority: P2)

I recorded my salary with a mistake, or late. When I fix it, the cycle and the money set aside are right again.

**Why this priority**: A mistake here changes every other number, but it is less frequent.

**Independent Test**: Record the fixed costs and the salary in both possible orders, with the same dates: every balance is the same.

**Acceptance Scenarios**:

1. **Given** a salary of 2,000 € with 900 € set aside and 20 %, **When** I change it to 2,500 €, **Then** the goal is 500 € and 900 € are still set aside (D2).
2. **Given** a salary, **When** I delete it, **Then** its cycle and the money it set aside are undone. The payments already made are kept, because they did happen, and they come out of the free balance (D2).
3. **Given** a rent of 700 € due on 5 Dec, already paid from the free balance, **When** I record on 15 Dec a salary dated 5 Dec, **Then** 900 € are set aside on the 5th, the rent comes out of them, and 200 € are left (R18).
4. **Given** a salary, **When** I change its date, **Then** the money is set aside on the new date, and the payments made since then come out of it.

---

### User Story 5 - My plan changes during the cycle (Priority: P2)

I add, change or cancel a fixed cost in the middle of the cycle, and the money set aside follows.

**Why this priority**: It keeps "set aside" true between two salaries.

**Independent Test**: With 900 € set aside, change rent from 700 € to 750 € before it is paid (950 €), cancel the phone (750 €) and add a gym of 30 € (780 €).

**Acceptance Scenarios**:

1. **Given** a rent of 700 € not paid yet this cycle, **When** I change it to 750 €, **Then** 50 € more are set aside, taken from the free balance.
2. **Given** a rent already paid this cycle, **When** I change it, **Then** nothing moves now; the next salary sets aside the new amount.
3. **Given** a phone of 200 € not paid yet this cycle, **When** I cancel it, **Then** its 200 € go back to the free balance.
4. **Given** a current cycle, **When** I add a gym of 30 €, **Then** 30 € are set aside now.
5. **Given** any of these changes, **Then** the goal of the current cycle does not change (R13).

### Edge Cases

- **A payment is due before the first salary**: it comes out of the free balance.
- **A payment is due on the day of the salary**: the money is set aside first, and then paid.
- **I add a fixed cost, or change its next date, to a date in the past**: before saving, the app says how many payments it will record and their total, and asks me to confirm. This protects me from a wrong year.
- **The app stays open past midnight, or I come back to it the next day**: the payments due are recorded then, without having to close it.
- **Recording payments is interrupted** (the phone turns off): either a payment and its new next date are both saved, or neither is.
- **The date of a payment is edited**: the next payment does not move.
- **A cancelled fixed cost**: it is not paid anymore; its past payments stay.
- **Correcting a payment of a previous cycle**: the app shows the effect on the balance and asks to confirm, as for any movement (R27).
- **A cycle opened before this feature**: it keeps nothing set aside, and its payments come out of the free balance.

## Requirements _(mandatory)_

### Functional Requirements

**Setting aside**

- **FR-001**: Recording a salary MUST set aside one payment of each active fixed cost, on the salary's date and together with its cycle: all is saved or nothing is (R4, R17).
- **FR-002**: The cycle's goal MUST take into account the money set aside (R3, R24). If the salary does not cover the fixed costs, the app MUST warn me when I record it.
- **FR-003**: Setting money aside MUST NOT change the total balance (R9).

**Paying**

- **FR-004**: The app MUST record every payment due up to today, each on its own date, when it is opened, when I come back to it, and after a fixed cost is saved (R5, R17).
- **FR-005**: Each payment MUST be recorded exactly once, even if the app is closed in the middle or opened many times.
- **FR-006**: After a payment, the next date MUST move one month or 4 weeks. A monthly cost keeps its day: in a shorter month it is paid on the last day, and then it goes back to its day.
- **FR-007**: A payment MUST take what is set aside on its date and the rest from the free balance, and never leave the fixed costs pocket below 0 (R17, D3).
- **FR-008**: I MUST see each payment as one movement, with the name of its fixed cost and its full amount, wherever its money came from.

**Correcting**

- **FR-009**: I MUST be able to edit the amount, date, category and note of an automatic payment, and delete it. This MUST NOT change the plan.
- **FR-010**: When a payment is changed to a lower amount, or deleted, the money left MUST go to the free balance. When it is changed to a higher one, the difference MUST come out of the free balance, not out of the money set aside for other fixed costs.
- **FR-011**: Editing a salary MUST recalculate its goal and keep the amount it set aside; deleting it MUST undo its cycle and what it set aside, and keep the payments already made (D2).
- **FR-012**: The balances MUST NOT depend on the order in which I record a salary and the payments: only on their dates.
- **FR-013**: The money set aside by a salary MUST appear in the list of movements, but it cannot be edited or deleted on its own: it follows its salary.

**Changing the plan during the cycle**

- **FR-014**: With a current cycle, adding a fixed cost MUST set aside one payment; changing the amount of one not paid yet this cycle MUST adjust what is set aside; cancelling one not paid yet MUST give its money back to the free balance.
- **FR-015**: No change to the plan MUST change the goal of an existing cycle (R13, R19).
- **FR-016**: Before saving a next payment date that is already due, the app MUST show how many payments it will record and their total, and ask to confirm.
- **FR-017**: The plan screen MUST show how much is set aside now for fixed costs.

### Key Entities

- **Money set aside**: what is reserved for fixed costs, in one place. A salary fills it and payments empty it.
- **Payment of a fixed cost**: an expense that the app records by itself, linked to its fixed cost.
- **Fixed cost**: from F2, plus the day of the month on which it is paid.

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: Opening the app 100 times on the same day records each payment due exactly once.
- **SC-002**: After any sequence of salaries, payments, corrections and plan changes, total balance = free balance + money set aside, to the cent (R9), and the money set aside is never negative.
- **SC-003**: With the same plan, the same salaries and payments give the same balances to the cent, whatever the order in which they are recorded.
- **SC-004**: After three months without opening the app, it opens with every payment recorded in under 2 seconds.

## Assumptions

- **Variable fixed costs** use the configured amount, and I correct each payment. There is no reminder to do it.
- **A cost added during the cycle is set aside now**, even if its first payment comes after the next salary. "Can spend" is then too low rather than too high.
- **A salary recorded late** sets aside the fixed costs of today's plan, not the ones I had on its date.
- **What is left over in the pocket** when a new salary arrives stays there and is added to the new money set aside.
- The app does not notify me of the payments it records; I see them in the list.

## Rule changes in this feature

These gaps are not covered by `docs/business-rules.md` and are added to it, with their examples, in the same PR:

- **R17**: a monthly cost keeps its day after a shorter month; a fixed cost added during a cycle is set aside at once.
- **R17**: editing or deleting an automatic payment moves the difference to or from the free balance (settles the open question on variable fixed costs).
- **D2**: after a salary is recorded late, edited or deleted, the payments take their money again in date order.

## Out of Scope

- The home screen with "can spend" and "still to save" (F5, #13).
- Upcoming payments (F10, #19), notifications, and reminders for variable bills.
- Paying a fixed cost early or skipping one before its date.
- Savings pockets (F4, #12), and the start date and opening balances (F6, #14).
