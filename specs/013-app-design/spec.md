# Feature Specification: App design

**Feature Branch**: `feat/44-app-design`

**Created**: 2026-12-30

**Status**: Approved

**Input**: Issue #44. The app works but looks basic. Give all of it a clear design based on CashMind v1: colors, motion, how things open and close, and messages that say what is wrong. The theme can be light, dark or like the phone.

The design itself is in [`docs/design.md`](../../docs/design.md). The developer approved a mock-up of it on 2026-12-30. No money rule changes: R1–R29 give the same amounts as before.

## User Scenarios & Testing _(mandatory)_

### User Story 1 - Find my way with one tap (Priority: P1)

Home, Movements, Pockets and Plan are always one tap away, and adding a movement too.

**Independent Test**: from each part of the app, open the other three and the new movement form.

**Acceptance Scenarios**:

1. **Given** any of the four parts, **When** I tap another one in the bar, **Then** it opens and the bar shows where I am.
2. **Given** the Pockets tab, **When** I add a movement with + and save it, **Then** the form closes and I am still in Pockets.
3. **Given** the Movements tab, **When** I choose "By category", **Then** I see what F8 showed on its own screen.

### User Story 2 - The app says what happens (Priority: P1)

After every action I know if it worked, and if not, what to do.

**Acceptance Scenarios**:

1. **Given** a new expense, **When** I save it, **Then** a short message says so, with what I can spend now.
2. **Given** a form with something written, **When** I close it without saving, **Then** the app asks before losing it.
3. **Given** a form without changes, **When** I close it, **Then** it closes without asking.
4. **Given** a save that fails, **When** I am told, **Then** it says that nothing changed, and what I wrote is still there.
5. **Given** a list with nothing in it, **Then** it says what goes there and how to start.

### User Story 3 - Choose the theme (Priority: P2)

**Acceptance Scenarios**:

1. **Given** a new installation, **Then** the app follows the phone.
2. **Given** the settings, **When** I choose "Dark", **Then** the whole app is dark at once, and also the next time it opens.
3. **Given** "Like my phone", **When** the phone changes, **Then** the app changes too.

### User Story 4 - Motion that helps (Priority: P3)

**Acceptance Scenarios**:

1. **Given** a form, **When** it opens and closes, **Then** it goes up and down over the screen that I was in.
2. **Given** a phone with its animations removed, **Then** everything appears and disappears at once.

### Edge Cases

- A form that is saving cannot be closed.
- The app locks (R25) with a question or a form open: nothing shows above the lock, and it is still there after unlocking.
- A link that opens a form directly: closing it leads to the first screen.
- Text at the phone's largest size: nothing is cut and every button can be reached.

## Requirements _(mandatory)_

- **FR-001**: The four main parts MUST be in a bar at the bottom, with the action to add a movement in the middle.
- **FR-002**: Every form MUST open over the screen that opened it, and return to it.
- **FR-003**: The app MUST offer the themes "Like my phone" (default), "Light" and "Dark", and remember the choice.
- **FR-004**: Closing a form with changes that are not saved MUST ask first.
- **FR-005**: Every action that succeeds MUST say so; every one that fails MUST say what did not change and what to do.
- **FR-006**: Color MUST never be the only sign of something.
- **FR-007**: Animations MUST be off when the phone asks for it.
- **FR-008**: All the behavior of F1–F10 and F12 MUST stay, except where each thing is on the screen.
- **FR-009**: From the approved mock-up, some screens MUST also show amounts that the rules already give: how the salary is split (Plan), the balances after a move, quick amounts to save, and what each pocket got in this cycle. All of them come from `domain/`.

## Success Criteria _(mandatory)_

- **SC-001**: Any of the four parts, and the new movement form, opens with one tap from the other three.
- **SC-002**: Text has a contrast of at least 4.5:1 in both themes (3:1 for big text).
- **SC-003**: The amounts on every screen are the same as before the change.

## Assumptions

- Icons and colors of pockets and categories are fixed: choosing them is not part of this issue.
- The theme is the only new thing that is stored.
