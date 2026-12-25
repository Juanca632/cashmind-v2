# Feature Specification: F8 · Spending by category

**Feature Branch**: `feat/16-categories`

**Created**: 2026-12-25

**Status**: Approved by the developer on 2026-12-25

**Input**: Issue #16: "Current cycle's spending split by category, largest first, with simple bars."

**Rules** (`docs/business-rules.md`): R2, R14, R17, R22, R26

All examples use this cycle: rent 700 € paid (fixed cost, Housing), groceries 120 €, a dinner of 60 € with a refund of 30 € (Eating out), and a train ticket of 450 € paid from the pocket "Travel" (Transport).

## User Scenarios & Testing _(mandatory)_

### User Story 1 - I know where my money goes (Priority: P1)

From the first screen I open "Spending" and see how much I have spent this cycle in each category, the largest first.

**Why this priority**: The first screen says how much I spend and how fast, but not on what.

**Independent Test**: In the example, open "Spending": Housing 700 €, Transport 450 €, Groceries 120 €, Eating out 30 €, and a total of 1,300 €.

**Acceptance Scenarios**:

1. **Given** the example, **When** I open "Spending", **Then** I see the four categories in that order, each with its amount and a bar, and the total 1,300 €.
2. **Given** the example, **When** I look at the bars, **Then** Housing fills the whole width, and the others are in proportion to it.
3. **Given** the example, **When** I look for Leisure, **Then** it is not there, because I have spent nothing on it.
4. **Given** the example, **When** I record 400 € of groceries and open "Spending" again, **Then** Groceries is 520 € and goes above Transport.
5. **Given** the example, **When** I move money to savings or receive an income, **Then** nothing of this changes.

---

### User Story 2 - The refunds are right (Priority: P2)

What I get back does not count as spent.

**Why this priority**: Without it, a dinner that friends paid back would look like my own spending. It only matters when there are refunds.

**Independent Test**: A dinner of 60 € and a refund of 30 € in Eating out show 30 €.

**Acceptance Scenarios**:

1. **Given** the example, **When** I open "Spending", **Then** Eating out is 30 €, not 60 € (R14).
2. **Given** the example, **When** the other 30 € of the dinner come back, **Then** Eating out is no longer listed and the total is 1,270 €.
3. **Given** the example, **When** a refund of 25 € arrives for something in Health that I bought in the previous cycle, **Then** Health is the last one, with −25 € and no bar, and the total is 1,275 €.

### Edge Cases

- **A fixed cost that is set aside but not paid yet**: it does not count until the day it is paid (R17).
- **A new salary**: a new cycle starts, so "Spending" starts again at 0 €.
- **Nothing spent in this cycle**: "Nothing spent yet", without a list.
- **Before my first salary**: there is no cycle, so it counts everything I have recorded, like the list of the first screen.
- **Two categories with the same amount**: they keep the order of the list in R22.
- **I correct an old expense, its category included**: the amounts change when I come back.
- **A category that is tiny next to the largest**: its bar is still visible.

## Requirements _(mandatory)_

### Functional Requirements

- **FR-001**: The first screen MUST have a link to "Spending".
- **FR-002**: "Spending" MUST show the total of the current cycle and since which date it counts.
- **FR-003**: It MUST count every expense of the cycle: fixed costs and those paid from any pocket included (R22, R26).
- **FR-004**: Refunds MUST be subtracted from their category (R14).
- **FR-005**: It MUST list only the categories whose amount is not 0 €, the largest first.
- **FR-006**: A category below 0 € MUST be listed with its sign and without a bar, so that the list always adds up to the total.
- **FR-007**: Each category MUST have a bar in proportion to the largest one. The name and the amount are always written, so the bar is never the only signal.
- **FR-008**: It MUST say that fixed costs are included, because the total is higher than the spending in the chart of the first screen (R20).
- **FR-009**: The data MUST be up to date whenever the screen is shown.

### Key Entities

No new data. It comes from the movements and the current cycle.

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: I know which category takes the most within 5 seconds of opening the app, with one tap.
- **SC-002**: The example shows exactly 700 €, 450 €, 120 € and 30 €, and a total of 1,300 €.
- **SC-003**: With any list of movements, the amounts of the list add up to the total.
- **SC-004**: Names and amounts can be read in full on a small phone with large text.

## Assumptions

- **It is a screen of its own**, because the first one is already full: the three numbers, the pace, the chart and the movements.
- **All bars have the same color**: the name says which category it is.
- **No percentages**: the bars already show the proportion, and the amounts are what I compare with my plan.
- Light theme, like the rest of the app.

## Rule changes in this feature

R14 (`docs/business-rules.md`) gets one detail, with an example: a category can go below 0 € when a refund arrives in a later cycle than its expense, and it is shown like that.

## Out of Scope

- Previous cycles. The imported history (F11, #20) is only for statistics, so seeing older cycles is decided there.
- Tapping a category to see its movements.
- Limits or alerts per category, and my own categories (Later).
