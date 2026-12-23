# Quickstart: check F3 · Automatic cycle

## Automated

```bash
npm run lint && npm run typecheck && npm test
```

## On the phone

Run `npm start` and scan the QR code with Expo Go. **First open the app with the data of F2**: it must open, with everything still there. If the plan has a fixed cost whose next payment is already past, the app records those payments when it opens. Then delete the movements and cancel the fixed costs to start clean. "Today" is the day of the test.

| #   | Do this                                                                                         | Expect                                                                                      |
| --- | ----------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| 1   | In the plan, save 20 % and add rent, 700 €, monthly, next payment **yesterday**                 | It asks to confirm 1 payment of 700 €. The list shows Rent, dated yesterday; balance −700 € |
| 2   | Add phone, 200 €, monthly, next payment in 5 days                                               | No question; nothing in the list                                                            |
| 3   | Record a salary of 2,000 € dated **3 days ago**                                                 | Balance 1,300 €. The list shows 900 € set aside; the plan shows 200 € set aside now         |
| 4   | Close the app and open it, twice                                                                | Nothing changes: a single Rent payment                                                      |
| 5   | Open the Rent payment and change it to 712 €                                                    | Balance 1,288 €; still 200 € set aside; the plan still says 700 €                           |
| 6   | Change phone to 230 € in the plan                                                               | 230 € set aside; balance unchanged; the goal is still 400 €                                 |
| 7   | Add gym, 30 €, every 4 weeks, next payment **today**                                            | It asks to confirm 1 payment; the Gym payment appears; still 230 € set aside                |
| 8   | Cancel phone                                                                                    | 0 € set aside; balance unchanged                                                            |
| 9   | Delete the Gym payment                                                                          | Balance goes up 30 €. Close and open: it does not come back                                 |
| 10  | Delete the salary                                                                               | The money set aside disappears; the Rent payment stays; balance −712 €                      |
| 11  | Add a fixed cost with a next date five years ago                                                | The question shows about 60 payments and their total. Cancel: nothing is saved              |
| 12  | Add a fixed cost due **tomorrow**, leave the app open in the background, and come back tomorrow | Its payment is in the list                                                                  |

Also check that the list is easy to understand: which rows are payments, and which one is money set aside.
