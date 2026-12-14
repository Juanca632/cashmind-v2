# CashMind

[![CI](https://github.com/Juanca632/cashmind-v2/actions/workflows/ci.yml/badge.svg)](https://github.com/Juanca632/cashmind-v2/actions/workflows/ci.yml)

A personal finance app for Android: **save first, spend after.** When the salary arrives, fixed costs are set aside and a savings goal is fixed; the app then tells you how much you can spend and whether you are on pace.

> Work in progress. See the [milestones](https://github.com/Juanca632/cashmind-v2/milestones) for the plan.

## Stack

Expo (SDK 58) · React Native · TypeScript (strict) · Expo Router. Android only, local-first.

## Architecture

Three layers: `src/features/` (screens), `src/data/` (SQLite) and `src/domain/` (pure money rules, enforced by ESLint). See [docs/architecture.md](docs/architecture.md).

## Getting started

Requirements: Node.js 22+ and the [Expo Go](https://expo.dev/go) app on an Android phone (or an Android emulator).

```bash
npm install
npm start        # scan the QR code with Expo Go, or press "a" for the emulator
```

## Scripts

| Command             | What it does                                       |
| ------------------- | -------------------------------------------------- |
| `npm start`         | Start the Expo dev server                          |
| `npm run android`   | Start the dev server and open the Android emulator |
| `npm run lint`      | ESLint (with Prettier)                             |
| `npm run typecheck` | TypeScript type check                              |
| `npm test`          | Unit tests (Jest)                                  |
| `npm run format`    | Format all files with Prettier                     |

## License

[MIT](LICENSE)
