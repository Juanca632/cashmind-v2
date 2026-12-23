# Feature Specification: F4 · Savings pockets

**Feature Branch**: `feat/12-savings-pockets`

**Created**: 2026-12-23

**Status**: Approved

**Input**: Issue #12: "Create savings pockets, move money between the free balance and pockets, pay an expense from a pocket, and mark the cycle's savings as done."

**Rules** (`docs/business-rules.md`): R6, R9, R10, R11, R26, R27, R28, D2, D3, and the open question on closing a savings pocket that has money

All examples use the base example of the rules: salary 2,000 €, savings 20 % (goal 400 €), fixed costs 900 € → free balance 1,100 €.

## User Scenarios & Testing _(mandatory)_

### User Story 1 - I save money in a pocket (Priority: P1)

I create a pocket with a name, such as "Livret A", and move money to it. I see how much each pocket holds, how much I have saved in total and how much I still have to save this cycle.

**Why this priority**: It is what "save first" means. Without it the goal is a number I can never reach.

**Independent Test**: In the base example, create "Livret A" and move 250 € to it: the balance is still 2,000 €, the pocket holds 250 € and 150 € are still to save.

**Acceptance Scenarios**:

1. **Given** no pockets, **When** I create "Livret A", **Then** it appears with 0 €.
2. **Given** a goal of 400 €, **When** I move 250 € to Livret A, **Then** Livret A holds 250 €, the free balance is 850 €, the balance does not change, and 150 € are still to save (R11).
3. **Given** the same goal, **When** I move 500 €, **Then** the free balance is 600 € and nothing is left to save (R11).
4. **Given** Livret A with 250 € and Travel with 600 €, **When** I open my savings, **Then** I see both balances and a total of 850 €.
5. **Given** a pocket, **When** I open it, **Then** I see its balance and its movements, most recent first.

---

### User Story 2 - I take money back (Priority: P1)

I need some of the money I saved, so I move it back to the free balance.

**Why this priority**: Savings are my money. If I could not take it back, I would not dare to move it.

**Independent Test**: Goal of 400 €; move 400 € to Livret A and take out 300 €: Livret A holds 100 € and 300 € are still to save.

**Acceptance Scenarios**:

1. **Given** 400 € saved this cycle, **When** I take out 300 €, **Then** 300 € are still to save again (R11).
2. **Given** 600 € saved in previous cycles and nothing in this one, **When** I take out 200 €, **Then** 400 € are still to save, as before (R11).
3. **Given** a pocket with 100 €, **When** I try to take out 150 €, **Then** it is not saved and the app tells me that the pocket holds 100 €.

---

### User Story 3 - I pay from a pocket (Priority: P2)

I buy the flight I have been saving for, and I pay it from "Travel".

**Why this priority**: It is why many pockets exist, but it happens less often than saving.

**Independent Test**: Travel holds 600 €. Record an expense of 450 € paid from Travel: Travel holds 150 €, the balance drops by 450 €, and neither the free balance nor what is still to save changes.

**Acceptance Scenarios**:

1. **Given** Travel with 600 €, **When** I record a flight of 450 € paid from Travel, **Then** Travel holds 150 €, and the free balance and the pending savings do not change (R26).
2. **Given** a new expense, **When** I do not choose where it is paid from, **Then** it comes out of the free balance, as today.
3. **Given** Travel with 600 €, **When** I try to pay 650 € from it, **Then** it is not saved and the app tells me that Travel holds 600 €.
4. **Given** an expense recorded from the free balance by mistake, **When** I edit it and choose Travel, **Then** the money goes back to the free balance and comes out of Travel.

---

### User Story 4 - Done for this cycle (Priority: P2)

This month I cannot save the whole goal. I say that I am done, and the app stops asking, without changing my plan.

**Why this priority**: It makes the reminder bearable in a bad month, but it needs the reminder first.

**Independent Test**: Goal of 400 € with 250 € saved; tap "Done for this cycle": nothing is left to save and the plan still says 20 %. The next salary of 2,000 € has a goal of 400 € again.

**Acceptance Scenarios**:

1. **Given** 150 € still to save, **When** I open the app, **Then** the first screen reminds me of the 150 €.
2. **Given** that reminder, **When** I tap "Done for this cycle", **Then** nothing is left to save, the reminder disappears, and my savings % does not change (R11).
3. **Given** I tapped it by mistake, **When** I undo it during the same cycle, **Then** 150 € are still to save again.
4. **Given** a cycle marked as done, **When** the next salary arrives, **Then** the new cycle has its own goal and its reminder.
5. **Given** a goal of 0 €, a goal already reached, or no salary yet, **Then** there is no reminder and no "Done" button.

---

### User Story 5 - I close a pocket (Priority: P3)

The trip is over, so I close "Travel" and it no longer gets in the way.

**Why this priority**: Pockets work without it; it keeps the list tidy.

**Independent Test**: Livret A holds 600 €, 250 € of them saved this cycle. Close it and confirm: 600 € go to the free balance, 400 € are still to save, and the pocket moves to the closed ones with its movements.

**Acceptance Scenarios**:

1. **Given** an empty pocket, **When** I close it, **Then** it leaves the list of open pockets and I cannot use it for new movements.
2. **Given** a pocket with 600 €, 250 € of them saved this cycle, **When** I close it, **Then** the app tells me that 600 € go back to the free balance and asks me to confirm. If I accept, it counts as taking out savings: 400 € are still to save (R11).
3. **Given** a closed pocket, **When** I open it, **Then** I still see its movements, and I can reopen it. It reopens with 0 €.

### Edge Cases

- **I move more than my free balance** (1,200 € when 1,100 € are free): it is not saved, and the app tells me how much is free. The same applies when I correct a move to a higher amount.
- **I use a pocket before my first salary**: it works; there is no goal, so nothing is pending.
- **A move dated in a previous cycle**: it changes the balances, but not what is still to save in this cycle.
- **I correct an old move and its pocket would go below 0** (saved 600 €, paid 450 €, and I change the 600 € to 400 €): it is not saved, and the app says why.
- **A movement of a closed pocket**: its amount, date and pocket cannot be changed, and it cannot be deleted, until I reopen the pocket. Otherwise a closed pocket could hold money that I do not see.
- **I delete the salary**: the money in my pockets stays there (D2), and what is still to save is that of the cycle before.
- **After "Done", I take out savings**: nothing becomes pending again in this cycle.
- **The same name twice**: two open pockets cannot have the same name, ignoring capital letters and spaces around it.

## Requirements _(mandatory)_

### Functional Requirements

**Pockets**

- **FR-001**: I MUST be able to create a savings pocket with a name, and rename it. The name is required and unique among the open savings pockets.
- **FR-002**: I MUST see each open pocket with its balance, and the total of all of them. Money set aside for fixed costs is not part of this total.
- **FR-003**: I MUST see the movements of each pocket, most recent first.

**Moving money**

- **FR-004**: I MUST be able to move any amount from the free balance to an open pocket, and back, with a date up to today and an optional note (R11, R28).
- **FR-005**: Moving money MUST NOT change the total balance (R9).
- **FR-006**: Taking out or paying MUST NOT take more than the pocket holds; the app MUST say how much it holds.
- **FR-007**: Moving money into a pocket MUST NOT take more than the free balance holds, and correcting or deleting a move MUST NOT leave the free balance below 0 by taking money from it; the app MUST say how much is free. An expense is never blocked by the free balance, because it already happened.
- **FR-008**: I MUST be able to edit the amount, date and note of a move, and delete it. In a previous cycle, the app MUST show the effect on the free balance and ask to confirm (R27).
- **FR-009**: No correction MUST leave a savings pocket below 0.

**Paying from a pocket**

- **FR-010**: When I record or edit an expense, I MUST be able to choose whether it is paid from the free balance (the default) or from an open savings pocket.
- **FR-011**: An expense paid from a pocket MUST NOT change the free balance or the pending savings (R26).
- **FR-012**: The list of movements MUST show moves to and from pockets, and which pocket an expense was paid from.

**The goal of the cycle**

- **FR-013**: The app MUST show what is still to save this cycle, together with the goal and what is already saved (R11).
- **FR-014**: While something is pending, the first screen MUST remind me.
- **FR-015**: "Done for this cycle" MUST set the pending savings of the current cycle to 0 without changing the savings %, and I MUST be able to undo it during that cycle.

**Closing**

- **FR-016**: Closing a pocket that holds money MUST ask to confirm, and then move all its money to the free balance, dated today. The move and the closing are both saved, or neither is.
- **FR-017**: A closed pocket MUST keep its movements and stay visible apart from the open ones. I MUST be able to reopen it if its name is not in use.
- **FR-018**: The movements of a closed pocket MUST NOT change any balance until it is reopened: only their note and category can be edited.

### Key Entities

- **Savings pocket**: a name and whether it is open or closed. Its balance comes from its movements.
- **Move**: money that goes from the free balance to a pocket, or back.
- **Cycle**: from F1 and F3; it already keeps the goal and whether its savings are done.

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: After any sequence of moves, payments, corrections, closings and salaries, total balance = free balance + everything in pockets, to the cent (R9), and no savings pocket is negative.
- **SC-002**: From the first screen, I can save money in an existing pocket in under 15 seconds.
- **SC-003**: Every example of R11 and R26 gives exactly the numbers in the rules.
- **SC-004**: Closing a pocket never loses a cent: the free balance grows by exactly what the pocket held.

## Assumptions

- **The reminder is inside the app**, not a phone notification.
- **Limits use what the pocket or the free balance holds now**, not what it held on the date of the movement.
- **A refund goes to the free balance**, even if the expense was paid from a pocket. If I move it back to the pocket, it counts as saving.
- **To move money between two pockets** I take it out of one and move it to the other; what is still to save ends up the same.
- **The direction and the pocket of a move are not edited**: I delete it and record it again, like the type of a movement in F1.
- Simple screens, like those of F1–F3.

## Rule changes in this feature

These gaps are not covered by `docs/business-rules.md` and are added to it, with their examples, in the same PR:

- **R10**: closing a savings pocket sends its money to the free balance, which counts as taking out savings (settles the open question); a closed pocket can be reopened.
- **R11**: only the net of the cycle counts, so taking out old savings cancels what I saved in it, up to the goal. I cannot move more than the free balance into a pocket. "Done for this cycle" can be undone during its cycle, and taking out savings after it creates no pending savings.
- **R26**: an expense paid from a savings pocket cannot be higher than what it holds. It is not split, unlike a budget or a fixed cost (R16, R17).
- **D3**: a correction cannot leave a savings pocket below 0.

## Out of Scope

- The home screen with "can spend" (F5, #13).
- Money that was in my pockets before I started using the app (F6, #14).
- Budgets (F9, #18).
- Splitting the goal between pockets automatically, a target amount per pocket, interest and projections.
- Phone notifications.
