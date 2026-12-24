# Quickstart: check F5 · Home

## Automated

```bash
npm run lint && npm run typecheck && npm test
```

## On the phone or the simulator

Run `npm start` and open the app. **First open it with your data**: the balance must not change. Then start clean: delete the movements and cancel the fixed costs. Save 20 % in the plan and add rent, 900 €, monthly, next payment in 10 days.

| #   | Do this                                              | Expect                                                                                   |
| --- | ---------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| 1   | Open the app before any salary                       | Nothing about saving                                                                     |
| 2   | Record a salary of 2,000 €, dated 5 days ago         | You can spend **700 €**, the biggest number; balance 2,000 €; 400 € still to save        |
| 3   | Record a restaurant of 30 €                          | Can spend 670 €; balance 1,970 €                                                         |
| 4   | Create a pocket and move 250 € to it                 | Can still spend 670 €; balance 1,970 €; 150 € still to save                              |
| 5   | Tap "Done for this cycle"                            | 0 € still to save; can spend 820 €                                                       |
| 6   | Record an expense of 900 €                           | Can spend −80 €, in red                                                                  |
| 7   | Record an expense of 10 €, dated 10 days ago         | Can spend −90 €; the expense is not on the first screen, but it is in "All movements"    |
| 8   | Open that expense from "All movements" and delete it | It asks to confirm; you are back in "All movements"; can spend −80 € on the first screen |
| 9   | Edit the salary to 800 €                             | "Your salary does not cover your fixed costs"                                            |
| 10  | Set the phone's text to its largest size             | The three numbers can be read in full                                                    |
