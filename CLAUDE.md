@AGENTS.md

## Claude Code

- Talk to the developer in Spanish. Everything written to the repo is in English: code, comments, commits, PRs, issues and docs.
- Principles: `.specify/memory/constitution.md`. Money rules R1–R28 with their examples: `docs/business-rules.md` (source of truth; rule changes go through a PR). The plan, phases and decision log live in Notion.
- Work one issue at a time: explore → plan → implement → verify (`npm run lint`, `npm run typecheck`, `npm test`) → PR with `Closes #N`.
- Agents: before starting any issue, read `docs/agent-workflow.md`. It says which agent pattern the issue introduces and why; after the PR, add the outcome to its lessons log.
- New features (F1–F12) go through Spec Kit: `/speckit-specify` → `/speckit-plan` → `/speckit-tasks` → `/speckit-implement`.
- Update repo docs (README, `docs/`) in the same PR that changes what they describe.
- Money is always stored as integer cents.
- Three layers (see `docs/architecture.md`): money logic only in `src/domain/` as pure functions; `src/data/` reads/writes SQLite; `src/features/` holds screens and never calculates money.
- iOS simulator: use only the one that the developer already has open. Never create or boot another one: the Mac has 16 GB of RAM. Stop any server you started as soon as you finish with it.
