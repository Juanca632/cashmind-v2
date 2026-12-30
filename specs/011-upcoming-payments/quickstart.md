# Quickstart: check F10 · Upcoming payments

## Automated

```bash
npm run lint && npm run typecheck && npm test
```

## On the phone or the simulator

Run `npm start` and open the app with your data:

| #   | Do this                                                      | Expect                                                                       |
| --- | ------------------------------------------------------------ | ---------------------------------------------------------------------------- |
| 1   | Look at the first screen                                     | The fixed costs of the next 14 days, with date and amount, by date           |
| 2   | Tap one, change its amount and save                          | You are back on the first screen, with the new amount                        |
| 3   | "Pockets" → "New budget" → a name, 60 € and a date in 3 days | It is in the list with its date, also on the first screen                    |
| 4   | Open it, "Edit", "Remove date"                               | It leaves the first screen and stays in "Pockets"; can spend does not change |
| 5   | Give it today's date                                         | The first screen says "Today"                                                |
| 6   | Open it tomorrow, without paying                             | It is first, with "Overdue" in red                                           |
| 7   | Tap it, "Pay" and a category                                 | You are back on the first screen, and it is no longer in the list            |
