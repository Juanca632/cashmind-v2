# Quickstart: check F1 · Movements

## Automated

```bash
npm run lint && npm run typecheck && npm test
```

## On the phone

Run `npm start` and scan the QR code with Expo Go, starting without movements.

| #   | Do this                                                                  | Expect                                                          |
| --- | ------------------------------------------------------------------------ | --------------------------------------------------------------- |
| 1   | Open the app                                                             | Balance 0 € and an invitation to record the first movement      |
| 2   | Record a salary of 2,000 € dated about two months ago                    | Balance 2,000 €                                                 |
| 3   | Record an expense of 50 €, Groceries, dated a few days after that salary | Balance 1,950 €                                                 |
| 4   | Record a salary of 2,000 € dated a few days ago                          | Balance 3,950 €                                                 |
| 5   | Record an expense of `12,50` €, Eating out, today                        | Balance 3,937.50 €, at the top of the list                      |
| 6   | Edit that expense to 10 €                                                | Saved without a confirmation; balance 3,940 €                   |
| 7   | Edit the 50 € expense to 15 €                                            | "This change modifies your current balance by +35 €. Continue?" |
| 8   | Cancel, and then repeat and accept                                       | First nothing changes; then balance 3,975 €                     |
| 9   | Delete the second salary                                                 | Warning that its cycle is deleted too; balance 1,975 €          |
| 10  | Try an expense without a category, with amount 0, and dated tomorrow     | The first two say what is wrong; tomorrow cannot be chosen      |
| 11  | Close the app completely and open it again                               | Everything is still there                                       |

Also check that the keyboard does not cover the form, and time how long recording an expense takes (SC-001: under 15 seconds).

For SC-004, load 1,000 movements with a temporary script that is not committed, and check that the list opens in under 1 second.
