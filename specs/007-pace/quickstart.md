# Quickstart: check F7 · Spending pace

## Automated

```bash
npm run lint && npm run typecheck && npm test
```

## On the phone or the simulator

Run `npm start` and open the app with your data. Look at the first screen:

| #   | Do this                                           | Expect                                                                                       |
| --- | ------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| 1   | Open the app                                      | A colored dot with words, "You can spend ~X € a day until …" and the chart under the numbers |
| 2   | Record a normal expense                           | The amount per day goes down and the solid line goes up                                      |
| 3   | Record one bigger than what you can spend         | Red, "You're over your plan", no amount per day                                              |
| 4   | Delete it                                         | Everything is as before                                                                      |
| 5   | Tap "Done for this cycle" if something is pending | The amount per day goes up                                                                   |
| 6   | Open the app the next day                         | The amount per day and the chart use the new date                                            |
| 7   | Set the phone's text to its largest size          | The status and the sentence can be read in full                                              |
