# Feature Specification: F7 · Spending pace

**Feature Branch**: `feat/15-pace`

**Created**: 2026-12-24

**Status**: Approved by the developer on 2026-12-25

**Input**: Issue #15: "Pace chart on home: cumulative spending vs. a straight line over the estimated cycle, status and '~X € per day until [date]'."

**Rules** (`docs/business-rules.md`): R6, R11, R20, R22, R24 and the edge cases "I spend more than I can spend" and "The salary does not arrive, or arrives late"

All examples use the one of R20: salary on 25 Nov, so the next one is expected on 25 Dec, and 700 € to spend. Today is 8 Dec, day 14 of 30. I have spent 390 € and I can spend 310 €.

## User Scenarios & Testing _(mandatory)_

### User Story 1 - I know if I am spending too fast (Priority: P1)

I open the app and, next to what I can spend, I read whether I am going at a good pace and how much I can spend a day until my next salary.

**Why this priority**: "310 €" alone does not tell me if it is a lot or a little. This does.

**Independent Test**: In the example, open the app: "You're going fast" and "~19 € a day until 25 Dec".

**Acceptance Scenarios**:

1. **Given** the example, **When** I open the app, **Then** I see 🔴 "You're going fast" and "You can spend ~19 € a day until 25 Dec" (390 € against 327 € expected; 310 € / 16 days).
2. **Given** the example, **When** a refund of 60 € arrives, **Then** I have spent 330 €, 🟡 "A little fast", and ~23 € a day.
3. **Given** the example with 400 € still to save, **When** I tap "Done for this cycle", **Then** I can spend 710 €, 🟢 "On track", and ~44 € a day.
4. **Given** the example, **When** another income of 50 € arrives, **Then** I can spend 360 € and ~22 € a day.
5. **Given** the example, **When** the rent is paid from what was set aside, or I move money to savings while there is still something to save, **Then** nothing of this changes (R20).

---

### User Story 2 - I see it in a chart (Priority: P1)

Under the numbers, a small chart draws what I have spent day by day against a straight line: what I would have spent at an even pace.

**Why this priority**: It shows at a glance when I went too fast, and whether I am recovering.

**Independent Test**: In the example, the chart goes from 25 Nov to 25 Dec, the spending ends today at 390 €, above the line, which ends at 700 €.

**Acceptance Scenarios**:

1. **Given** the example, **When** I look at the chart, **Then** I see the spending from 25 Nov to today, the straight line from 0 € to 700 € on 25 Dec, and both dates.
2. **Given** a day without expenses, **When** I look at the chart, **Then** the spending stays flat that day.
3. **Given** the example, **When** I record an expense or correct an old one, **Then** the chart changes when I come back to the first screen.

---

### User Story 3 - It tells the truth when things go wrong (Priority: P2)

If I spend more than my plan allows, or my salary is late, the pace does not keep saying that all is well.

**Why this priority**: A wrong 🟢 is worse than no pace at all.

**Independent Test**: With can spend at −50 €, the status is red, and there is no amount per day.

**Acceptance Scenarios**:

1. **Given** the example, **When** I record an expense of 360 €, **Then** can spend is −50 €, 🔴 "You're over your plan", and no amount per day.
2. **Given** I can spend 50 € and today is 28 Dec without a new salary, **When** I open the app, **Then** "Your salary hasn't arrived yet" replaces the amount per day, and the status is 🟢.
3. **Given** the same day with can spend at −100 €, **When** I open the app, **Then** the status is 🔴.
4. **Given** it is late, **When** I record the new salary, **Then** a new cycle starts: the chart begins again at 0 €.

### Edge Cases

- **Before my first salary**: there is no cycle, so there is no pace or chart. The reminder of F6 is there instead.
- **The first day**: the chart is one short segment, from 0 € to what I spent that day. A purchase of 60 € out of 700 € is already 🔴, because the line only allows 23 € that day. It corrects itself in two or three days.
- **I can spend 0 €, or less than one cent a day**: "Nothing left to spend until 25 Dec". The status follows the line.
- **The last day before the estimated date**: "You can spend ~40 € today".
- **Less than 1 € a day**: the cents are shown ("~0.31 € a day"), never "~0 €".
- **I got back more than I spent** (a refund of something from the last cycle): the spending is below 0 €, and the chart shows it as 0 €.
- **My salary does not cover the fixed costs** (R24): I start with can spend below 0 €, so it is 🔴 from the first day.
- **The date of the phone is before the salary**: the pace is not shown.
- **The date of the phone goes back after I recorded an expense**: the expense still counts, as spent today.
- **The app stays open past midnight, or I come back the next day**: the pace uses the new date.

## Requirements _(mandatory)_

### Functional Requirements

**The status and the amount per day**

- **FR-001**: While there is a cycle, the first screen MUST show the status of R20, with a color **and** words, so that color is not the only signal.
- **FR-002**: The status MUST be red whenever can spend is below 0, even if the spending is under the line.
- **FR-003**: From the estimated date on, the spending MUST be compared with the end of the line, which stops growing.
- **FR-004**: The screen MUST say how much I can spend a day and until which date, in whole euros rounded down, or with cents below 1 €.
- **FR-005**: It MUST NOT give an amount per day when can spend is 0 € or less, or when the salary is late. When it is late, it MUST say so.

**The chart**

- **FR-006**: The chart MUST show the spending of each day of the cycle up to today, added up, and the straight line from 0 € to what I have spent plus what I can still spend.
- **FR-007**: It MUST go from the day of the salary to the estimated date, or to today if the salary is late, with both dates and the amount at the end of the line.
- **FR-008**: What the chart shows MUST also be available as text for screen readers.

**On the first screen**

- **FR-009**: Can spend MUST still be the most prominent number, and the three numbers MUST still be seen without scrolling (F5).
- **FR-010**: The pace MUST be up to date whenever the screen is shown, also on a new day.
- **FR-011**: Before the first salary, the screen MUST NOT show a pace.

### Key Entities

No new data. The pace comes from the movements, the current cycle and can spend.

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: I know if I am going too fast within 2 seconds of opening the app, without tapping.
- **SC-002**: The example of R20 shows exactly 700 €, 390 €, red and ~19 € a day.
- **SC-003**: With any list of movements, the status is never green or yellow while can spend is below 0.
- **SC-004**: The status, the sentence and the dates can be read in full on a small phone with large text.

## Assumptions

- **The estimated date is only used here**: my salary can arrive before or after it, and no money changes because of it (R20).
- **Colors follow the status**, not the amount: a warning is one word away from being understood without color.
- **The chart cannot be tapped**: it has no detail per day.
- Light theme, like the rest of the app.

## Rule changes in this feature

R20 (`docs/business-rules.md`) gets two details, with examples:

- The status is always red while can spend is below 0.
- From the estimated date on, the line stays at its end instead of growing. Today, spending 100 € too much with a late salary would be shown as green.

## Out of Scope

- Comparing with previous cycles or with my usual pace (Later).
- Spending by category (F8, #16) and upcoming payments (F10, #19).
- Notifications.
