# Quickstart: check F2 · Plan

## Automated

```bash
npm run lint && npm run typecheck && npm test
```

## On the phone

Run `npm start` and scan the QR code with Expo Go. Start without movements: delete the ones from earlier tests.

| #   | Do this                                                                   | Expect                                                                                    |
| --- | ------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| 1   | Tap "Plan" on the first screen                                            | Total 0 €, an invitation to add the first fixed cost, and why the maximum is missing      |
| 2   | Save 20 % of savings                                                      | Saved, although there is no salary yet                                                    |
| 3   | Go back and record a salary of 2,000 €, dated today                       | Balance 2,000 €                                                                           |
| 4   | In the plan, add rent: 700 €, monthly, Housing, the next 5th              | Total 700 €, "35 % of your salary", maximum 65 %                                          |
| 5   | Add phone: 200 €, monthly, Subscriptions, the next 12th                   | Total 900 €, "45 % of your salary", maximum 55 %                                          |
| 6   | Enter 60 % and save                                                       | Not saved; it explains that the maximum is 55 %                                           |
| 7   | Enter 55 % and save                                                       | Saved. It says that it applies from the next salary, and this cycle's goal is still 400 € |
| 8   | Add gym: 100 €, every 4 weeks, Health, with a next payment date last week | Saved. Warning: 55 % no longer fits and the new maximum is 50 %                           |
| 9   | Edit rent to 2,500 €                                                      | Warning that the salary does not cover the fixed costs and nothing can be saved           |
| 10  | Save 0 %, and then try 1 %                                                | 0 % is saved; 1 % is not                                                                  |
| 11  | Put rent back to 700 €, and cancel the gym                                | It asks to confirm; then total 900 €                                                      |
| 12  | Try to add a fixed cost with nothing filled in                            | Name, amount, date and category each say what is missing                                  |
| 13  | Close the app completely and open it again                                | The plan is still there                                                                   |

Also check that the keyboard does not cover the fields, and that adding a fixed cost takes under 30 seconds (SC-001).

Pending from F1, on the movement form: a double tap on "Add movement" opens one form, and the list is up to date after saving.
