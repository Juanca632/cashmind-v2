# Quickstart: check F6 · First run

## Automated

```bash
npm run lint && npm run typecheck && npm test
```

## On the simulator

Use the simulator, not the phone: "Start from zero" is only offered until the setup is done, so keep the phone for your real money.

Run `npm start` and open the app. The table uses today as day 0; "6 days ago" is the day before the salary.

| #   | Do this                                                         | Expect                                                                                       |
| --- | --------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| 1   | Open the app with your test data                                | The setup, not the home screen. It asks: start from zero or keep your data                   |
| 2   | Choose "Start from zero" and cancel; close the app and open it  | Nothing was deleted: it asks again                                                           |
| 3   | Choose it again and confirm                                     | An empty setup                                                                               |
| 4   | Start date 6 days ago, account 500 €, add Livret A with 600 €   | Total 1,100 €                                                                                |
| 5   | Save                                                            | Your plan, with a notice about the next payment dates                                        |
| 6   | Save 20 % and add rent, 900 €, monthly, next payment 4 days ago | It asks to confirm 1 payment of 900 €                                                        |
| 7   | Go to the home screen                                           | Balance 200 €, can spend −400 € in red, and the reminder to record everything since that day |
| 8   | Record a salary of 2,000 €, 5 days ago                          | Balance 2,200 €, can spend 1,200 €, 400 € still to save. The reminder disappears             |
| 9   | Record an expense and look for 7 days ago in the calendar       | That day cannot be chosen                                                                    |
| 10  | All movements → Opening balances: change the account to 520 €   | It says +20 €. Balance 2,220 €, can spend 1,220 €                                            |
| 11  | There, add Travel with 300 €                                    | Balance 2,520 €, can spend still 1,220 €, still 400 € to save                                |
| 12  | Close the app and open it                                       | The home screen, not the setup                                                               |

Then, on the phone, set the app up with your real data.
