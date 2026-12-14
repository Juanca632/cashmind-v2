@AGENTS.md

## Claude Code

- Talk to the developer in Spanish. Everything written to the repo is in English: code, comments, commits, PRs, issues and docs.
- Source of truth for the plan and the business rules (R1–R28): the "MVP Plan" page in Notion. Each GitHub issue lists the rules it covers.
- Work one issue at a time: explore → plan → implement → verify (`npm run lint`, `npm run typecheck`, `npm test`) → PR with `Closes #N`.
- Update repo docs (README, `docs/`) in the same PR that changes what they describe.
- Money is always stored as integer cents.
- Three layers (see `docs/architecture.md`): money logic only in `src/domain/` as pure functions; `src/data/` reads/writes SQLite; `src/features/` holds screens and never calculates money.
