# Quickstart: check F4 · Savings pockets

## Automated

```bash
npm run lint && npm run typecheck && npm test
```

## On the phone or the simulator

Run `npm start` and open the app. **First open it with the data of F3**: the balance must not change. Then start clean: delete the movements and cancel the fixed costs. Save 20 % in the plan and add rent, 900 €, monthly, next payment in 10 days.

| #   | Do this                                                 | Expect                                                                                          |
| --- | ------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| 1   | Record a salary of 2,000 € dated today                  | Balance 2,000 €. The first screen says that 400 € are still to save                             |
| 2   | In Savings, create "Livret A"; try to create "livret a" | The first appears with 0 €; the second is refused                                               |
| 3   | Move 1,200 € to Livret A                                | Not saved: 1,100 € are free                                                                     |
| 4   | Move 250 € instead                                      | Livret A 250 €; 150 € still to save; balance still 2,000 €                                      |
| 5   | Tap "Done for this cycle", then "Undo" in Savings       | The reminder disappears and comes back with 150 €; the plan still says 20 %                     |
| 6   | Take out 100 €, then try to take out 200 €              | Livret A 150 €, 250 € still to save; the second is refused: it holds 150 €                      |
| 7   | Create "Travel", move 600 € to it                       | Total savings 750 €; nothing still to save                                                      |
| 8   | Record an expense of 450 € paid from Travel             | Balance 1,550 €; Travel 150 €; nothing still to save                                            |
| 9   | Try to change the move of 600 € to 400 €                | Not saved: Travel would be 50 € short                                                           |
| 10  | Edit the expense and pay it from the free balance       | Travel 600 €; balance still 1,550 €. The free balance goes below 0: an expense is never blocked |
| 11  | Close Travel                                            | It asks to confirm 600 €. Total savings 150 €; 250 € still to save                              |
| 12  | Open Travel among the closed ones, try to delete a move | Not deleted: reopen it first. Reopen it: 0 €                                                    |

Also check that the list of movements is easy to read: which rows are moves, and which expense came from a pocket.
