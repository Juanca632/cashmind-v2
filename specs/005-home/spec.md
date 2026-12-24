# Feature Specification: F5 · Home

**Feature Branch**: `feat/13-home`

**Created**: 2026-12-24

**Status**: Approved

**Input**: Issue #13: "Home screen with the three numbers and the cycle's movements."

**Rules** (`docs/business-rules.md`): R6, R7, R8, R9, R11, R15, R24 and the edge cases "Fixed costs + goal > salary" and "I spend more than I can spend"

All examples use the base example of the rules: salary 2,000 €, savings 20 % (goal 400 €), fixed costs 900 € → free balance 1,100 €, can spend 700 €.

## User Scenarios & Testing _(mandatory)_

### User Story 1 - I see what I can spend (Priority: P1)

I open the app and, without tapping anything, I see how much I can spend if I follow my plan. Next to it, smaller, are my real balance and what I still have to save this cycle.

**Why this priority**: It is the question the app exists to answer.

**Independent Test**: In the base example, open the app: balance 2,000 €, you can spend 700 € and 400 € still to save.

**Acceptance Scenarios**:

1. **Given** the base example, **When** I open the app, **Then** I see balance 2,000 €, **can spend 700 €** as the biggest number, and 400 € still to save (R6, R15).
2. **Given** the same, **When** I record a restaurant of 30 €, **Then** I can spend 670 € and the balance is 1,970 € (R7).
3. **Given** the same, **When** I move 250 € to Livret A, **Then** I can still spend 700 €, the balance does not change, and 150 € are still to save (R11).
4. **Given** 150 € still to save, **When** I tap "Done for this cycle", **Then** nothing is left to save and I can spend 850 € (R11).
5. **Given** 150 € left at the end of a cycle, with nothing left to save, **When** the next salary of 2,000 € arrives, **Then** I can spend 850 € (R8).

---

### User Story 2 - I am warned when the numbers are bad (Priority: P1)

If I spent more than my plan allows, I notice at a glance. If my salary does not even cover my fixed costs, the app tells me so.

**Why this priority**: A negative number that looks like any other would be missed, and it is when the app matters most.

**Independent Test**: Record a salary of 800 € with fixed costs of 900 €: can spend is −100 €, in red, with "Your salary does not cover your fixed costs".

**Acceptance Scenarios**:

1. **Given** I can spend 700 €, **When** I record an expense of 750 €, **Then** can spend is −50 €, in red. The expense is saved.
2. **Given** fixed costs of 900 €, **When** a salary of 800 € arrives, **Then** can spend is −100 €, in red, and I see the warning that my salary does not cover my fixed costs (R24).
3. **Given** a salary of 1,100 € and the same fixed costs, **When** I open the app, **Then** I can spend 0 €, 200 € are still to save, and there is neither red nor a warning (R24).

---

### User Story 3 - I see the movements of this cycle (Priority: P2)

Below the numbers I see what happened since my last salary. The older movements are one tap away.

**Why this priority**: It explains the numbers above it. Without it they would still be right.

**Independent Test**: With movements in two cycles, the home screen lists only those since the last salary, and "All movements" lists both cycles.

**Acceptance Scenarios**:

1. **Given** a salary on 25 Nov and another on 20 Dec, **When** I open the app on 24 Dec, **Then** the list starts at the salary of 20 Dec, most recent first.
2. **Given** the same, **When** I open "All movements", **Then** I see the movements of both cycles, and I can open and correct any of them as today.
3. **Given** no movements, **When** I open the app, **Then** I am invited to record the first one.

### Edge Cases

- **Before my first salary**: there is no goal, so can spend is the whole free balance and nothing is said about saving. The list shows every movement.
- **The goal is reached, or I tapped "Done"**: the screen says 0 € still to save, without the reminder or the button.
- **The goal is 0 €**: it also says 0 € still to save.
- **Can spend is negative only because of what is still to save** (300 € free, 400 € still to save → −100 €): it is shown in red like any other. If I tap "Done", I can spend 300 €.
- **The salary does not cover the fixed costs, but money was left from before** (150 € left, salary 800 €, fixed costs 900 €): I can spend 50 €, not in red, and the warning still appears.
- **I record a movement with a date in a previous cycle**: the numbers change, but it only appears in "All movements".
- **An automatic payment is recorded while the app is open**: the numbers and the list are updated.
- **Very large or long amounts** (−12,345.67 €): the three numbers can be read in full, also with the phone's large text.

## Requirements _(mandatory)_

### Functional Requirements

**The three numbers**

- **FR-001**: The first screen MUST show the total balance, can spend and what is still to save this cycle, without scrolling or tapping (R15).
- **FR-002**: Can spend MUST be the most prominent number.
- **FR-003**: Can spend MUST be the free balance minus the pending savings (R6). Before the first salary, nothing is pending.
- **FR-004**: The three numbers MUST be up to date whenever the screen is shown, and after "Done for this cycle" and automatic payments.
- **FR-005**: The reminder and "Done for this cycle" of F4 MUST stay on this screen while something is pending. Before the first salary, the screen MUST NOT mention saving.

**Warnings**

- **FR-006**: A negative can spend MUST be shown in red and with its minus sign, so that color is not the only signal.
- **FR-007**: While the salary of the current cycle does not cover its fixed costs, the screen MUST say so, whether or not can spend is negative (R24).

**Movements**

- **FR-008**: The first screen MUST list the movements dated on or after the start of the current cycle, most recent first, with the same rows as today. Before the first salary, it lists all of them.
- **FR-009**: I MUST be able to open a list of all movements from the first screen, and open any of them to correct it.
- **FR-010**: Recording a movement, the plan and the savings MUST stay one tap away from the first screen.

### Key Entities

No new data. The numbers come from the movements, the pockets and the current cycle of F1, F3 and F4.

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: I know how much I can spend within 2 seconds of the first screen appearing, without tapping.
- **SC-002**: Every example of R6, R7, R8, R11, R15 and R24 shows exactly the numbers in the rules.
- **SC-003**: After any sequence of movements, balance = can spend + still to save + everything in pockets, to the cent (R6, R9).
- **SC-004**: The three numbers can be read in full on a small phone with large text.

## Assumptions

- **The current cycle** is the one with the most recent salary date. It stays open until I record the next salary, even if it is late.
- **"Fixed costs of the cycle"** in the warning are those that the plan had when the salary was recorded, the same ones that set its goal (R19). Adding or cancelling one later does not change the warning.
- **The balance includes the money in pockets**, so it can be much higher than can spend. The screen does not break down the difference.
- Simple screens, like those of F1–F4, in the light theme.

## Rule changes in this feature

None. R15 already defines the screen.

## Out of Scope

- The pace chart, its status and "~X € a day" (F7, #15).
- The first run: start date and opening balances (F6, #14).
- Upcoming payments (F10, #19) and budgets (F9, #18).
- Browsing previous cycles one by one, search and filters.
