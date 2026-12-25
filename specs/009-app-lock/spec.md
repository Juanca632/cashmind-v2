# Feature Specification: F12 · App lock

**Feature Branch**: `feat/17-app-lock`

**Created**: 2026-12-25

**Status**: Approved by the developer on 2026-12-25

**Input**: Issue #17: "Optional app lock using the phone's unlock (fingerprint or PIN), like v1."

**Rules** (`docs/business-rules.md`): R25

"The phone's unlock" is what I use to unlock the phone: fingerprint, face, or its PIN, pattern or password.

## User Scenarios & Testing _(mandatory)_

### User Story 1 - Only I can see my money (Priority: P1)

With the lock on, whoever has my phone in their hands cannot open the app and see my money.

**Why this priority**: It is the reason for the feature.

**Independent Test**: With the lock on, leave the app for 2 minutes and come back: it asks for the fingerprint, and no amount can be seen until then.

**Acceptance Scenarios**:

1. **Given** the lock is on, **When** I leave for 2 minutes and come back, **Then** I see a locked screen without any amount, and the phone asks for my fingerprint by itself (R25).
2. **Given** the lock is on, **When** I leave for 30 seconds and come back, **Then** it does not ask for anything (R25).
3. **Given** the lock is on, **When** I open the app after closing it, **Then** it is locked, however short the time.
4. **Given** the locked screen, **When** I use my fingerprint or the PIN of the phone, **Then** I am where I was, with what I had typed still there.
5. **Given** the locked screen, **When** I cancel or fail, **Then** it stays locked, and "Unlock" asks again.
6. **Given** the lock is off, **When** I open the app or come back, **Then** it never asks.

---

### User Story 2 - I turn it on and off (Priority: P1)

From the first screen I open "Settings" and choose if I want the lock.

**Why this priority**: The lock is off until I turn it on, so nothing works without this.

**Independent Test**: Turn it on, close the app and open it: it is locked. Turn it off, do the same: it is not.

**Acceptance Scenarios**:

1. **Given** I have never changed it, **When** I open "Settings", **Then** "Lock the app" is off.
2. **Given** it is off, **When** I turn it on, **Then** the phone asks for my fingerprint, and it stays on only if I pass.
3. **Given** it is on, **When** I turn it off, **Then** the phone asks for my fingerprint, and it stays off only if I pass.
4. **Given** I changed it, **When** I close the app and open it, **Then** the setting is as I left it.

---

### User Story 3 - I am never shut out (Priority: P2)

If my phone has no unlock, the app does not lock.

**Why this priority**: My data is only on this phone. A lock that cannot be opened would mean losing it.

**Independent Test**: On a phone without PIN or fingerprint, the app opens normally, and the switch cannot be turned on.

**Acceptance Scenarios**:

1. **Given** my phone has no unlock, **When** I open "Settings", **Then** the switch is off and disabled, with "Set up a screen lock on your phone to use this."
2. **Given** the lock is on, **When** I remove the unlock of my phone and open the app, **Then** it opens without asking.
3. **Given** that case, **When** I set up an unlock on the phone again, **Then** the app locks again, because my choice was not changed.

### Edge Cases

- **Exactly 60 seconds away**: it does not ask. "More than 60 s" (R25).
- **I had a form or a message open**: the locked screen covers it too, and it is still there after I unlock. On iOS, only for testing, the system keeps its own messages above everything.
- **Too many failed attempts**: "Too many attempts. Try again in a moment.", and "Unlock" is still there.
- **The clock of the phone moved back while I was away**: if it is now earlier than when I left, the time away is not known, so it asks. A clock moved back by almost exactly the time away is not noticed.
- **The question itself takes me out of the app** (on some phones, the PIN is another screen): if I pass it, it does not count as leaving. If I cancel it after more than 60 s, the app is locked, and does not ask again by itself.
- **The back button on the locked screen**: it leaves the app. It never shows what is behind.
- **A fixed cost is due while the app is locked**: it is recorded as always, or as soon as I unlock if the app was closed, with its own date (R5).
- **I leave at the same moment that I unlock or turn the lock on**: that absence is measured like any other.
- **The phone never answers its question**: "Unlock" starts another one.
- **During the first run**: the lock is off, so the setup never asks.
- **"Start from zero"** (R18): it keeps the setting, as today.

## Requirements _(mandatory)_

### Functional Requirements

**The lock**

- **FR-001**: With the lock on, the app MUST lock when it opens, and when I come back after more than 60 seconds away.
- **FR-002**: While it is locked, no data MUST be visible, or readable by a screen reader: only the name of the app, "Unlock" and, if needed, why it failed.
- **FR-003**: The phone's question MUST appear by itself when the app locks, and again with "Unlock".
- **FR-004**: It MUST accept any unlock of the phone, its PIN included. The app MUST NOT have a password of its own.
- **FR-005**: After unlocking, I MUST be where I was, with what I had typed.
- **FR-006**: If the phone has no unlock, the app MUST NOT lock, and the setting MUST NOT change.

**The setting**

- **FR-007**: The first screen MUST have a button to "Settings", which has the switch "Lock the app".
- **FR-008**: The lock MUST be off until I turn it on.
- **FR-009**: Turning it on or off MUST need the phone's unlock. If I cancel or fail, nothing changes.
- **FR-010**: The switch MUST be disabled, and say why, if the phone has no unlock.

### Key Entities

No new data. The setting already exists in the database (`app_lock`) and is off by default.

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: With the lock on, the app does not show any amount before unlocking. While it comes back, the phone can show for a moment its own picture of the last screen, the one of the recent apps (see Out of Scope).
- **SC-002**: Unlocking takes one touch of the fingerprint sensor, without tapping anything first.
- **SC-003**: Looking at another app for up to 60 seconds never makes me unlock.
- **SC-004**: With the lock off, the app opens exactly as before.

## Assumptions

- **It controls who opens the app**. It does not encrypt the data in the phone.
- **The 60 seconds are fixed.**
- **"Settings" only has this switch** for now.

## Rule changes in this feature

R25 (`docs/business-rules.md`) gets three details, with examples: the app also locks every time it opens from scratch, it is off by default and changing it needs the unlock, and it does not lock if the phone has no unlock.

## Out of Scope

- Hiding the app in the list of recent apps: the phone can show there the last screen I saw. v1 did not hide it either.
- A password of the app, choosing the time, or locking only some screens.
- Encrypting the database.
- Other settings.
