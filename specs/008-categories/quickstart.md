# Quickstart: check F8 · Spending by category

## Automated

```bash
npm run lint && npm run typecheck && npm test
```

## On the phone or the simulator

Run `npm start` and open the app with your data:

| #   | Do this                                                    | Expect                                                                            |
| --- | ---------------------------------------------------------- | --------------------------------------------------------------------------------- |
| 1   | Tap "Spending" on the first screen                         | The total, since which date, and your categories from the largest to the smallest |
| 2   | Go back, record an expense in a category and open it again | That category and the total go up                                                 |
| 3   | Record a refund in the same category                       | They go down                                                                      |
| 4   | Delete both                                                | Everything is as before                                                           |
| 5   | Set the phone's text to its largest size                   | Names and amounts can be read in full                                             |
