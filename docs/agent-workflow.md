# Agent workflow

How this project uses AI agents, and the **roadmap**: each issue introduces at most one new agent pattern, used for a real need and explained to the developer. The project is also a learning ground for professional agentic workflows, so the _why_ of each pattern matters as much as the result.

## Before and after each issue

1. **Before starting:** find the issue's row in the [roadmap](#roadmap). Tell the developer which pattern it introduces, why this issue needs it, and when it would be the wrong tool. Check the current Claude Code docs before building the piece; the features change often.
2. **While working:** use the pattern as planned. If the work shows it does not fit, say so and fall back to a single agent: the roadmap serves the work, not the other way round.
3. **After the PR:**
   - Add a line to the [lessons log](#lessons-log) with what was used, its cost and whether it earned it.
   - Tick the roadmap row.
   - When something has been done by hand 2–3 times, propose turning it into a hook, skill or agent, and later moving it to the developer's `claude-starter-pack`.

## Principles

- **Single agent by default.** An extra agent costs 3–10× the tokens. It earns its place only by bringing one of three things:
  - **context isolation**: reading a lot to conclude a little;
  - **independence**: a fresh view without the author's bias, as with a **verifier**;
  - **parallelism**: independent tasks running at once.
- **Split by context, not by role.** "Planner, coder, tester, reviewer" agents spend more on hand-offs than on work. Give an agent a separate piece only when that piece needs different context. Keep sequential or tightly coupled work together.
- **A verifier is told to be exhaustive.** Verifiers tend to declare victory early. Their instructions name the full check to run (e.g. the whole test suite) and what to report.
- **Least privilege.** Every agent gets only the tools it needs. Reviewers and researchers are read-only.
- **Measure.** Record the cost (tokens, time) and the outcome of each pattern. An empty review is a data point, not proof: tests remain the strong evidence.
- **The human decides.** Agents prepare work; the developer approves plans, reviews PRs and merges.

## Building blocks

| Piece            | What it is                                                                        | Lives in                   |
| ---------------- | --------------------------------------------------------------------------------- | -------------------------- |
| One-off subagent | A fresh agent for one task; returns only its conclusion                           | Launched from the session  |
| Custom subagent  | A reusable agent: its own instructions, tools and model                           | `.claude/agents/<name>.md` |
| Skill            | Packaged instructions, invoked as `/name`; some run an agent                      | `.claude/skills/`          |
| Worktree         | An isolated copy of the repo on its own branch, so parallel agents do not collide | `git worktree`             |
| Hook             | A command the harness runs automatically on an event (e.g. before a tool call)    | `.claude/settings.json`    |
| Headless agent   | Claude running in CI without a human at the keyboard                              | `.github/workflows/`       |

## Roadmap

| Status | Issue                       | Pattern introduced                                                 | Why here                                                                                                                                                                                 |
| ------ | --------------------------- | ------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ✅     | #5 SQLite                   | **One-off research subagent**, plus **`/code-review` as verifier** | Long docs (Expo, Anthropic) read outside the main context. First independent review of a PR.                                                                                             |
| ✅     | #6 Balances and golden rule | **First custom subagent: `rule-test-writer`** (generator-verifier) | Domain tests written from `docs/business-rules.md` alone, without seeing the implementation. Tests then follow the rule, not the code. This also enforces test-first (Constitution III). |
| ✅     | #6                          | **`/code-review` at `high`** on `domain/`                          | Money logic deserves the deeper review. Compare its findings and cost with the `medium` run on #5.                                                                                       |
| ✅     | #7 and #8 (domain)          | **Parallel agents in worktrees**, each with `rule-test-writer`     | Two independent modules, so this is genuine parallelism. Practises orchestration: split, launch, merge, resolve.                                                                         |
| ✅     | F1 Movements                | **Spec Kit + agents**: research subagent during `/speckit-plan`    | The first spec-driven feature. Agents feed the plan; the developer approves it before any code.                                                                                          |
| ✅     | F2 Plan                     | **Custom reviewer: `constitution-reviewer`** (read-only)           | A verifier that checks this repo's own principles: cents, pure `domain/`, every example is a test, no money math in screens.                                                             |
| ✅     | F3 Automatic cycle          | **Hook** before each commit of Claude: lint, typecheck and tests   | Automate only what has been done by hand 2–3 times; these ran by hand in F1 and F2. Wrong for slow checks or for judgement.                                                              |
| ✅     | F5 Home and later screens   | **UI verifier**: an agent that runs the app and checks the screen  | The verifier pattern applied to UI instead of code.                                                                                                                                      |
| ⬜     | Release v1.0.0              | **Headless agent in CI** reviewing PRs                             | Agents as part of the team's pipeline, not just the local session.                                                                                                                       |
| ⬜     | End of each phase           | **Retrospective**: lessons log, then `claude-starter-pack`         | Turns what worked into reusable, portable tooling.                                                                                                                                       |

## Lessons log

Newest first. One line per issue: pattern, cost, verdict.

- **App design (#44):**
  - No new pattern, but the largest use of **parallel agents** so far. The main session built the shared pieces and a brief first; then five agents redesigned one group of screens each (about 180–235k tokens and 4–8 minutes each), in the same folder and with separate files. Nothing collided. They still wrote the same small piece three times ("this no longer exists"), because none could see the others: join those by hand afterwards.
  - Asking one of them to criticise the shared pieces paid off: an amount could be read aloud under the lock, and there was an empty screen between the splash and the app.
  - Looking at the simulator found what 1,339 tests could not: with the largest text, words broke in the middle and small texts were bigger than the main amount.
  - `constitution-reviewer` (about 318k tokens, 153 s) found new advice on the first screen that was wrong for some cases of R11. A general reviewer (about 314k tokens, 458 s) ran the tests again with the animations on, and found that a double tap closed two screens.
  - Four agents then used the app in the simulator with Maestro, which can tap. They found no wrong amount, but five details that hand-made tests skip: the keyboard over Save, a new amount mixed with the old one, errors that stayed after the correction. One simulator means taking turns, so 77 flows were too many: before a version, a few basic journeys are enough, and the rules stay in the unit tests.
- **F10 (#19):**
  - No new pattern. `rule-test-writer` (about 53k tokens, 108 s) wrote 37 tests of the new module while the main session gave budgets a date. All of them passed on the first implementation, which reuses the function that pays the fixed costs.
  - The most useful check was a test of mine that failed: it closed on another screen than I expected. Budgets could now be opened from the first screen, and paying one left its closed screen behind.
  - `/code-review high` (about 200k tokens, 154 s) found that my fix of that had the same problem when the budget is the first screen, and that on iOS opening the calendar of an overdue budget changed its date.
  - `constitution-reviewer` (about 137k tokens, 93 s) found the iOS problem too, and that I had weakened a random test of F9: half of its budgets had a past date, so they were refused and nobody noticed.
  - `ui-verifier` was not used: the main session seeded a database and looked at the screens itself. Two screenshots were wrong at first, because the text size only changes when the app starts again.
  - Twenty-four planted bugs were caught, with a passing baseline.

- **F9 (#18):**
  - No new pattern. `rule-test-writer` wrote 68 tests of the new module in about 55k tokens and 119 s, while the main session did the migration, the lists and the screens. All of them passed on the first implementation.
  - `constitution-reviewer` (about 174k tokens, 115 s) found no violation, but seven requirements that were tested only in part. The best one: "everything is saved, or nothing is" had no test that failed in the middle of a payment.
  - `/code-review high` (about 270k tokens, 154 s) found nothing important.
  - `ui-verifier` was not used: the main session seeded a database and looked at the screens itself. With the largest text, the € of a total went to its own line, also on the screens of F4. The four cards are now one component.
  - Twenty of twenty-one planted bugs were caught, with a passing baseline. The other one was a condition that was not needed, and it was removed.
  - A test that ended before its form had closed made the next four fail, and each of them passed alone. A screen test ends when the screen it waits for is there.

- **F12 (#17):**
  - No new pattern. `rule-test-writer` was not used: the only rule is one comparison, and the rest is the order of events of the phone. `ui-verifier` was not used either: the main session looked at the few screens itself.
  - `/code-review high` ran twice. The first one (about 168k tokens, 250 s) found six real problems that 43 green tests and 22 caught planted bugs had missed, all in the order of events: for example, leaving at the same moment as unlocking left the app open for hours. The component was written again, so it was reviewed again (about 150k tokens, 221 s): three more. One of them, cancelling the PIN hours later showed the money, was something the main session had looked at and dismissed.
  - `constitution-reviewer` (about 109k tokens, 175 s) found three of the same problems on its own, and that the 60 s rule belonged in `domain/`.
  - Planted bugs that survived after the second version pointed at code that was not needed. Removing it was better than testing it.
  - The tests answer for the phone, so they only prove the orders of events that somebody thought of. The real fingerprint and PIN are checked by hand.

- **F8 (#16):**
  - No new pattern, and again the main session wrote the tests first, because `categories.ts` already had logic.
  - `ui-verifier` (about 38k tokens, 218 s) found the only real problem: with the largest text, a very large amount broke in the middle of the number. A look at the first screen before calling it had already found that the fourth link went to a second line.
  - `constitution-reviewer` (about 81k tokens, 44 s) found no violation, but a test that did not prove its requirement: it opened the screen only after recording the expense, so it could not show that the list is up to date the second time.
  - `/code-review high` (about 139k tokens, 88 s) found nothing. The feature adds one function and one screen.
  - Twelve planted bugs were each caught, with a passing baseline.

- **F7 (#15):**
  - No new pattern. `rule-test-writer` was not used: `pace.ts` already had its logic from #8, and that agent must not see one. The main session wrote the tests first, and 28 of them failed as expected.
  - Writing the spec was the best check: running its examples through the code of #8 showed a late salary with 100 € too much spent as 🟢. That code had independent tests and had passed two reviews; nobody had asked it that question.
  - `/code-review high` (about 157k tokens, 168 s) found one real problem: if the date of the phone goes back, an expense already recorded left the pace but not can spend, and the status was 🟢. It got a failing test before its fix.
  - `constitution-reviewer` (about 92k tokens, 59 s) found no violation. One of its questions led to a fix: with a late salary, the text for screen readers did not say up to which day the chart goes.
  - `ui-verifier` (about 49k tokens, 272 s) matched 18 cases with the spec, against 209k tokens and 13 min in F6. The difference was a ready script that seeds a case and takes its screenshot.
  - Seventeen of eighteen planted bugs were caught, with a passing baseline. The other one only makes the screen load again more often than needed.

- **F6 (#14):**
  - `/code-review high` (about 231k tokens, 207 s) found four real problems that 974 green tests had missed. The worst one: "Continue" in the setup threw away a savings % that I had typed, so the first cycle would have opened with 0 %. Each one got a failing test before its fix.
  - `constitution-reviewer` (about 153k tokens, 85 s) found one of them too, payments recorded before I choose what to do with my data, plus a task of the plan that nobody had done (T018) and an error that moved to another row.
  - Fixing the payments showed a gap in the rules: what happens with a fixed cost that was due before the start date. R18 now says it.
  - `rule-test-writer` wrote 67 tests in about 60k tokens. One caught a real difference with the contract: the total accepted amounts that are not valid.
  - `ui-verifier` (about 209k tokens, 13 min) found no problem against the spec, and two looks worth changing: a locked field that seemed editable, and the button that deletes everything as the most visible one. It is the slowest check by far. Its doubt about links that open the first screen was compared with `main`: it was there before.
  - After a redirect of `Stack.Protected` from the first route, the router (SDK 58) sends no focus event, so `useFocusEffect` never runs. The screen tests showed it as an empty setup. The setup loads with a normal effect.
  - The developer's own try found what no agent did: a button that seemed to do nothing, probably because the errors were at the top of the form. Looking for it, a copy of the app that did the setup by itself, in the simulator and with its own database, also showed that the plan opened with no screen behind it. `simctl` cannot tap, so a copy that presses its own buttons is the way to check a flow.
  - Seventeen planted bugs were caught in 14 s. That looked too fast, so the untouched copy was run as well: it passed. Without that run, a broken copy would also "catch" everything.

- **F5 (#13):**
  - `ui-verifier` (new, about 131k tokens, 292 s) prepared 12 cases in a database of its own and read a screenshot of each one. At the normal text size everything matched. At the largest one it found four problems that 864 green tests could not see: a long amount squeezed the title of its row into one letter per line, the three numbers did not fit on the screen, can spend no longer stood out, and a button without margins.
  - The first fix of the row passed every test and did nothing: only a new screenshot showed it. A layout fix is not done until it is seen.
  - It cannot tap or scroll. That was enough here, because the screen tests press the buttons.
  - `constitution-reviewer` (about 109k tokens, 48 s) found one amount compared with 0 in the screen, inherited from F4. `/code-review high` (about 217k tokens, 173 s) found nothing; the feature adds almost no logic.
  - `rule-test-writer` wrote 60 tests in about 57k tokens and 139 s, while the main session built the screens. All of them passed on the first implementation.
  - Eleven planted bugs were each caught by the tests.

- **F4 (#12):**
  - No new pattern: the roadmap had none, and none was missing.
  - `rule-test-writer` wrote 110 tests in about 64k tokens and 161 s, while the main session wrote the use cases and screens. All of them passed on the first implementation. The calculations had no bugs; the two that the reviews found were in the texts.
  - `constitution-reviewer` (about 179k tokens, 145 s) and `/code-review high` (about 210k tokens, 240 s) both found that a refused correction told me a wrong balance. Only `/code-review` found that moving an old expense from a pocket to the free balance said that nothing changed. Both had 786 green tests around them: the tests checked the numbers, not the sentences that explain them.
  - `constitution-reviewer` also listed the requirements without a test (the confirmation for a previous cycle, the note of a move). That list is its most useful part.
  - Thirteen planted bugs were each caught by the tests.

- **F3 (#11):**
  - The commit hook takes about 4 s, because the three checks run at the same time. Its first real run was a mistake: the `if` filter is approximate and also ran it on a long script that was not a commit, which it blocked. The script now reads the command itself.
  - `/code-review high` (about 224k tokens, 291 s) found seven real problems and reproduced each one. `constitution-reviewer` (about 216k tokens, 142 s) found the main one on its own: a payment could use the money of another fixed cost. 623 green tests had missed it, because the examples of the gym had no other fixed cost in the pocket.
  - Most of them had one cause, a common pocket, so the design changed instead of patching each case: money is now set aside for one payment of one fixed cost. The seven scenarios became tests that failed first.
  - `rule-test-writer` wrote 96 tests in about 81k tokens and 161 s. They followed the contract, so they had the same blind spot as the design: independent tests do not question the contract.
  - Twelve planted bugs were each caught by the tests.
  - 623 green tests missed that on iOS the screens started under the header. A screenshot of the simulator showed it, as in F1: only the real app finds this kind of bug.
  - A field reported as accepting one digit could not be reproduced, by a throwaway UI test in the simulator or by hand-made variants. Nothing was changed blindly: the outcome is a test that types key by key, checked against three planted bugs.

- **F2 (#10):**
  - `constitution-reviewer` (Sonnet) was tried first on a copy with three planted violations: float money in a form, a maximum calculated in a screen and a transaction in a repository. It found the three, and reported no violation on the real branch. About 115k tokens and 66 s for the real run. Worth it: its questions led to a missing test, a gap in R23 and one real bug.
  - It has no Bash, so it cannot change anything. The price is that someone must give it the diff as a file, and it noticed that the file was already out of date.
  - `/code-review medium` used about 152k tokens and 105 s and found two real bugs: the same one, an outdated maximum in the savings field, and a new savings % that was ignored if the phone's clock had been set back. Each got a failing test before its fix. The two reviewers overlap little, so both stay for features with screens and money rules.
  - `rule-test-writer` wrote 78 tests in about 39k tokens and 57 s, while the main session wrote the use case tests. It raised three unclear cases; the literal reading was kept in all of them.
  - Friction: the running session did not see the new agent for several minutes. It was run with `claude -p --agent constitution-reviewer` instead.

- **F1 (#9):**
  - The research subagent used about 142k tokens and 139 s to answer seven questions for `/speckit-plan`. Worth it: it found two traps before any code existed (UTC dates give yesterday just after midnight; expo-sqlite transactions cannot be nested). Its main claims were checked against the installed source.
  - `rule-test-writer` wrote 90 tests in about 38k tokens and 115 s, while the main session connected the database. It raised two unclear cases (`12.` and `.5`), decided by the main session.
  - 356 green tests missed a crash on the first launch on a phone: Expo Go opened CashMind v1's `cashmind.db`. The tests always start from an empty database. Only running the real app finds this kind of bug.
  - `/code-review medium` used about 173k tokens and found three real navigation bugs that the tests and the phone check had missed: a double tap opened two forms, a form opened on its own did not close, and leaving during a save left the list out of date. Each one got a failing test before its fix.
  - A planted bug (no guard against a double tap) passed the first version of its test, because SQLite's own error hid it. Checking that a test can fail is worth the minute it takes.

- **#7 and #8:**
  - Before splitting, a shared contract was written by hand: the types, the date helpers (with tests) and empty stubs. Writing it surfaced a helper both sides needed (`addOneMonth`). Then two `rule-test-writer` agents and two implementers ran in two worktrees, and the merge had no conflicts.
  - Cost: tests about 58k tokens (#7, 172 s) and 37k (#8, 93 s); implementations about 100k (#7, 47 s) and 92k (#8, 39 s). Running in parallel saved wall time, not tokens. Worth it for two independent modules; not for tightly coupled ones.
  - The test writer made an arithmetic mistake in one #7 test. The implementer reported it instead of editing the test, and a hand check confirmed it. Generator and verifier checked each other.
  - Their `// AMBIGUOUS:` notes turned into four decisions for the developer, recorded in R20 and R23 before or right after the code.
  - Friction: a worktree has no `node_modules`; it was linked from the main checkout.
- **#6:**
  - `rule-test-writer` (Sonnet) wrote 38 tests from the rules alone in about 34k tokens and 84 s; a follow-up test cost about 4k more. Worth it. Before any test existed, it forced a missing rule into the open: D3, which kind of movement moves money in which direction.
  - A planted bug (clamping a pocket at 0) was caught only by the seeded property test of the golden rule, not by any hand-written example.
  - `/code-review high` used about 79k tokens and found one real gap: D3 did not say who splits an expense bigger than its pocket (R16, R17). The rule was fixed. Similar cost to `medium` on #5, with a useful result.
  - The agent's report was checked, not trusted: `git status` for the files it touched, the test run, and a read of every test.
- **#5:**
  - The research subagent read about 60k tokens of docs and returned a one-page summary. It was worth it: it found the testing approach (`node:sqlite`) that shaped the design.
  - `/code-review medium` used about 85k tokens and reported no findings. Cheap reassurance, not proof; the 42 tests carry the evidence.
  - Gap: the repositories were written before their tests. #6 fixes this with `rule-test-writer`.

## Sources

- Anthropic, [Building multi-agent systems: when and how to use them](https://claude.com/resources/articles/building-multi-agent-systems-when-and-how-to-use-them)
- Anthropic, [How and when to use subagents in Claude Code](https://claude.com/blog/how-and-when-to-use-subagents-in-claude-code)
- [Claude Code docs: subagents](https://code.claude.com/docs/en/subagents)
