# CashMind

[![CI](https://github.com/Juanca632/cashmind-v2/actions/workflows/ci.yml/badge.svg)](https://github.com/Juanca632/cashmind-v2/actions/workflows/ci.yml)

A personal finance app for Android: **save first, spend after.** When the salary arrives, fixed costs are set aside and a savings goal is fixed; the app then tells you how much you can spend and whether you are on pace.

> Work in progress. See the [milestones](https://github.com/Juanca632/cashmind-v2/milestones) for the plan.

## Stack

Expo (SDK 58) · React Native · TypeScript (strict) · Expo Router. Made for Android; it also runs on iOS for testing. Local-first.

## Architecture

Three layers: `src/features/` (screens), `src/data/` (SQLite) and `src/domain/` (pure money rules, enforced by ESLint). See [docs/architecture.md](docs/architecture.md).

The money rules (R1–R28, with examples) are in [docs/business-rules.md](docs/business-rules.md), and the project principles in the [constitution](.specify/memory/constitution.md). Features are built with [Spec Kit](https://github.com/github/spec-kit): spec → plan → tasks → code.

The project is built with AI agents (Claude Code). [docs/agent-workflow.md](docs/agent-workflow.md) holds the principles, the roadmap of agent patterns introduced issue by issue, and a log of what each one cost and whether it was worth it.

## Getting started

Requirements: Node.js 22+ and the [Expo Go](https://expo.dev/go) app on an Android phone (or an Android emulator). On a Mac with Xcode, the iOS simulator also works; Expo installs Expo Go in it.

```bash
npm install
npm start        # scan the QR code with Expo Go, or press "a" (Android) or "i" (iOS)
```

## Scripts

| Command             | What it does                                       |
| ------------------- | -------------------------------------------------- |
| `npm start`         | Start the Expo dev server                          |
| `npm run android`   | Start the dev server and open the Android emulator |
| `npm run ios`       | Start the dev server and open the iOS simulator    |
| `npm run lint`      | ESLint (with Prettier)                             |
| `npm run typecheck` | TypeScript type check                              |
| `npm test`          | Unit tests (Jest)                                  |
| `npm run format`    | Format all files with Prettier                     |

## License

[MIT](LICENSE)
